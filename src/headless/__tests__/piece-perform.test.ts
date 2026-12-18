import { describe, expect, it } from 'vitest'
import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject } from '../../core/json'
import { type PartSound } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { dbOf } from '../piece/series'
import { anyPiece, bowed, played, recording, STRICT } from './piece-support'

const PIANO = { sound: 'felt-piano' }
/** One part and one section: what most of these need. */
const one = (play: unknown, more: JsonObject = {}, part: JsonObject = PIANO): JsonObject => ({
  parts: { a: part },
  sections: { A: { bars: 2, play: { a: play } } as JsonObject },
  ...more,
})

const round = (value: number): number => Math.round(value * 1e6) / 1e6
const times = ({ notes }: PlayedPart): number[] => notes.map(({ atSec }) => round(atSec))
const lengths = ({ notes }: PlayedPart): number[] => notes.map(({ durSec }) => round(durSec))

describe('what is played', () => {
  it('lies where the tempo of its section puts it', async () => {
    const { a } = await played({
      parts: { a: PIANO },
      sections: {
        A: { bars: 1, play: { a: 'C4:2 D4:2' } },
        B: { bars: 1, tempo: 60, play: { a: 'E4:1 F4:3' } },
      },
      form: 'A B A',
    })
    expect(times(a)).toEqual([0, 1, 2, 3, 6, 7])
    expect(lengths(a)).toEqual([1, 1, 1, 3, 1, 1])
    expect(a.notes.map(({ note, beat }) => [note, beat])).toEqual([
      ...[
        [60, 0],
        [62, 2],
        [64, 4],
        [65, 5],
      ],
      ...[
        [60, 8],
        [62, 10],
      ],
    ])
  })

  it('comes ever later where the tempo slows down', async () => {
    const { a } = await played(
      one('C4:4 | D4:4', {
        sections: { A: { bars: 2, tempo: [120, 60], play: { a: 'C4:4 | D4:4' } } },
      }),
    )
    // Beats last from half a second to a whole one, so the second half takes longer than the first.
    const [, second] = times(a)
    expect(second).toBeCloseTo((60 / 7.5) * Math.log(120 / 90), 6)
    expect(lengths(a)[1]).toBeCloseTo((60 / 7.5) * Math.log(90 / 60), 6)
  })

  it('strays from its place as a hand does, a chord together, and never before the start', async () => {
    const chords = '[C4 E4 G4]:1 [D4 F4 A4]:1 [E4 G4 B4]:1 [F4 A4 C5]:1'
    const loose = await played(one(chords, { feel: { loose: 1, touch: 1 } }))
    const strict = await played(one(chords))
    const apart = loose.a.notes.map(({ atSec }, i) => atSec - strict.a.notes[i].atSec)
    expect(Math.max(...apart.map(Math.abs))).toBeGreaterThan(0.004)
    expect(Math.max(...apart.map(Math.abs))).toBeLessThanOrEqual(0.03)
    expect(new Set(loose.a.notes.map(({ atSec }) => atSec)).size).toBe(8)
    expect(Math.min(...loose.a.notes.map(({ atSec }) => atSec))).toBeGreaterThanOrEqual(0)
    expect(new Set(loose.a.notes.map(({ gain }) => gain)).size).toBeGreaterThan(8)
    expect(new Set(strict.a.notes.map(({ gain }) => gain))).toEqual(new Set([0.72]))
  })

  it('strays by 30 ms at most, and by a fourth of the way to the note beside it where that is less', async () => {
    // Notes a fourth of a second apart, and an eighth of that.
    for (const [text, most] of [
      ['(C4:1 D4:1)*64', 0.03],
      ['(C4:1/8 D4:1/8)*64', 0.25 / 32],
    ] as const) {
      const song = { sections: { A: { bars: 32, tempo: 240, play: { a: text } } } } as JsonObject
      const strict = times((await played(one(null, song))).a)
      const { a } = await played(one(null, { ...song, feel: { ...STRICT, loose: 1, touch: 1 } }))
      const furthest = Math.max(...times(a).map((sec, i) => Math.abs(sec - strict[i])))
      expect(furthest, text).toBeLessThanOrEqual(most)
      expect(furthest, text).toBeGreaterThan(0.85 * most)
      // In how hard it is struck it strays by 0.4 at most.
      const softest = Math.min(...a.notes.map(({ gain }) => gain))
      expect(softest, text).toBeGreaterThanOrEqual(0.72 - 0.4)
      expect(softest, text).toBeLessThan(0.72 - 0.8 * 0.4)
    }
  })

  it('strays by no more where the tempo has come down, and by no less', async () => {
    const play = { a: '(C4:.5 D4:.5)*64' }
    const song = { sections: { A: { bars: 16, tempo: [240, 40], play } } } as JsonObject
    const loose = await played(one(null, { ...song, feel: { ...STRICT, loose: 1 } }))
    const strict = await played(one(null, song))
    const apart = loose.a.notes.map(({ atSec }, i) => Math.abs(atSec - strict.a.notes[i].atSec))
    for (const part of [apart.slice(0, 32), apart.slice(-32)]) {
      expect(Math.max(...part)).toBeGreaterThan(0.015)
      expect(Math.max(...part)).toBeLessThanOrEqual(0.03)
    }
  })

  it('stays in order, however near its notes are, however far a hand strays and however slow it rolls', async () => {
    // Notes and chords of 31 ms, and notes tied to a grace note before them.
    const fast = '(C4:1/8 [D4 F4 A4]:1/8)*16 | (E4:1/8 F4:7/8)*4'
    const song = one(
      { notes: fast, hold: 1.04 },
      { tempo: 240, feel: { ...STRICT, loose: 1, roll: 400 } },
      { sound: 'my-bow' },
    )
    const { a } = await played(song, bowed('struck'))
    const beats = a.notes.map(({ beat }) => beat)
    expect(beats).toEqual([...beats].sort((x, y) => x - y))
    for (const { slurred, atSec, durSec, goesOn } of a.notes) {
      expect(durSec).toBeGreaterThan(0.005)
      if (slurred || !goesOn) continue
      expect(
        a.notes.some((next) => next.slurred && Math.abs(next.atSec - atSec - durSec) < 1e-9),
      ).toBe(true)
    }
  })

  it('leaves every other section as it was played when one is changed', async () => {
    const song = (second: string): JsonObject => ({
      parts: { a: PIANO },
      feel: { loose: 1, touch: 1 },
      sections: {
        A: { bars: 1, play: { a: 'C4:1 D4:1 E4:1 F4:1' } },
        B: { bars: 1, play: { a: second } },
      },
      form: 'A B A',
    })
    const before = (await played(song('G4:2 A4:2'))).a.notes
    const after = (await played(song('G4:1 A4:1 B4:1 C5:1'))).a.notes
    expect(after.slice(0, 4)).toEqual(before.slice(0, 4))
    expect(after.slice(8)).toEqual(before.slice(6))
    // The second time is not the first time again.
    const [first, second] = [after.slice(0, 4), after.slice(8)]
    expect(second.map(({ gain }) => gain)).not.toEqual(first.map(({ gain }) => gain))
  })

  it('strays in its own way in each part, in each section and each time round', async () => {
    const play = { a: 'C4:1 D4:1 E4:1 F4:1', b: 'C4:1 D4:1 E4:1 F4:1' }
    const { a, b } = await played({
      ...{ parts: { a: PIANO, b: PIANO }, feel: { loose: 1, touch: 1 }, form: 'A A B' },
      sections: { A: { bars: 1, play }, B: { bars: 1, play } },
    })
    const ways = [a, b].flatMap(({ notes }) =>
      [0, 4, 8].map((from) => notes.slice(from, from + 4).map(({ gain }) => gain)),
    )
    expect(new Set(ways.map((gains) => gains.join())).size).toBe(6)
  })

  it('begins with its pickup, which a piece that loops plays over its own end', async () => {
    const section = { A: { bars: 2, pickup: 1, play: { a: 'A3:1 | C4:4 | E4:4' } } }
    const once = await played(one(null, { sections: section }))
    expect(times(once.a)).toEqual([0, 0.5, 2.5])
    const loops = await played(one(null, { sections: section, loop: true }))
    expect(times(loops.a)).toEqual([0, 2, 3.5])
    expect(loops.a.notes.map(({ note, beat }) => [note, beat])).toEqual([
      [60, 0],
      [64, 4],
      [57, 7],
    ])
  })
})

describe('how hard it is played', () => {
  const gains = ({ notes }: PlayedPart): number[] => notes.map(({ gain }) => round(gain))
  const shaped = { ...STRICT, shape: 1 }
  const loudAt = (part: PlayedPart, ...seconds: readonly number[]): number[] => {
    const lane = new ParamLane({ breakpoints: part.swell ?? [], defaultValue: 1 })
    return seconds.map((sec) => Math.round(10 * dbOf(lane.valueAt(sec))) / 10)
  }
  const UP = 'C4:1 D4:1 E4:1 F4:1 | G4:1 A4:1 F4:1 D4:1'
  const SOFT = UP.replace(/:1/g, ':1@64')

  it('grows to the highest note of a phrase and falls away, with weight on the first of a bar', async () => {
    const { a } = await played(one(SOFT, { feel: shaped }))
    const [first, second, , , fifth, top, , last] = gains(a)
    const said = 64 / 127
    expect(Math.max(...gains(a))).toBe(fifth)
    expect(top).toBeCloseTo(said * 1.42, 4)
    expect(first).toBeCloseTo(said * (1 - 0.6 * 0.42) * 1.16, 4)
    expect(second).toBeLessThan(first)
    expect(last).toBeLessThan(said)
    expect(a.swell).toBeUndefined()
    const flat = await played(one(SOFT))
    expect(new Set(gains(flat.a))).toEqual(new Set([round(said)]))
    const half = await played(one(SOFT, { feel: { ...STRICT, shape: 0.5 } }))
    expect(gains(half.a)[5]).toBeCloseTo(said * 1.21, 4)
    // A key cannot be struck harder than it can.
    const hard = await played(one(UP, { feel: shaped }))
    expect(Math.max(...gains(hard.a))).toBe(1)
  })

  it('falls into the same phrases however long its notes are held', async () => {
    const chords = 'Am | F | C | G'
    const bars = 'C4:1@64 D4:1@64 E4:1@64 r:1 | A4:2@64 F4:2@64'
    const plays: JsonObject[] = [
      { notes: `${bars} | ${bars}` },
      { follow: 'chords', rhythm: 'x.x.....x.......|'.repeat(2) },
      { follow: 'arp', rhythm: 'xxxx....|'.repeat(4) },
      { steps: { C4: 'x.x.x.x.|'.repeat(4) }, step: 0.5 },
    ]
    for (const play of plays) {
      const held = async (more: JsonObject): Promise<number[]> => {
        const sections = { A: { bars: 4, chords, play: { a: { ...play, ...more } } } }
        return gains((await played(one(null, { sections, feel: shaped }))).a)
      }
      const said = await held({})
      expect(new Set(said).size, JSON.stringify(play)).toBeGreaterThan(3)
      for (const hold of [0.3, 1.04, 1.5]) expect(await held({ hold }), `${hold}`).toEqual(said)
    }
  })

  it('has its weight on the first beat of each bar, however many beats that has', async () => {
    for (const [meter, beats] of [
      ['3/4', 3],
      ['5/4', 5],
    ] as const) {
      const notes = Array.from({ length: 2 }, () => 'C4:1@64 '.repeat(beats)).join('|')
      const sections = { A: { bars: 2, meter, play: { a: notes } } } as JsonObject
      const { a } = await played(one(null, { sections, feel: shaped }))
      // Beside the second beats, which are as far into their phrase or nearly so.
      const [first, second] = gains(a).slice(beats)
      expect(first / second, meter).toBeGreaterThan(1.1)
      expect(first / second, meter).toBeLessThan(1.2)
    }
  })

  it('has its phrases in all that it plays at once, as one hand does', async () => {
    const both = [{ notes: 'C4:4@64 | r:4' }, { notes: 'E4:1@64 F4:1@64 A4:1@64 F4:1@64 | r:4' }]
    const { a } = await played(one(both, { feel: shaped }))
    const start = (64 / 127) * (1 - 0.6 * 0.42) * 1.16
    expect(a.notes.map(({ note }) => note)).toEqual([60, 64, 65, 69, 65])
    for (const gain of gains(a).slice(0, 2)) expect(gain).toBeCloseTo(start, 4)
    expect(gains(a)[3]).toBeCloseTo((64 / 127) * 1.42 * 1.08, 4)
  })

  it('is as it says for a note that stands alone, where nothing but its start can be hard', async () => {
    const alone = 'r:1 C4:1@64 r:2 | r:1 [E4 G4]:.5@64 r:2.5'
    const both = [{ notes: alone }, { hold: 'C2' }]
    for (const [play, kind] of [
      [alone, undefined],
      [both, undefined],
      [both, 'struck'],
    ] as const) {
      const { a } = await played(one(play, { feel: shaped }, { sound: 'my-bow' }), bowed(kind))
      expect(gains(a), `${kind}`).toEqual([64, 64, 64].map((level) => round(level / 127)))
    }
    // Two of them are a phrase, which goes to the higher one, and so is one on a bow, which grows in it.
    const { a } = await played(one('r:1 C4:1@64 E4:1@64 r:1 | r:4', { feel: shaped }))
    expect(gains(a)[0]).toBeLessThan(gains(a)[1])
    const bow = await played(one(alone, { feel: shaped }, { sound: 'my-bow' }), bowed('struck'))
    for (const gain of gains(bow.a)) expect(gain).toBeCloseTo((64 / 127) * (1 - 0.6 * 0.42), 4)
    expect(Math.max(...(bow.a.swell ?? []).map(({ value }) => dbOf(value)))).toBeGreaterThan(8)
  })

  it('is as it is written for drums', async () => {
    const steps = { steps: { kick: 'X.o.x...' } }
    const kit = { sound: 'drum-kit' }
    const { a } = await played(one(steps, { feel: shaped }, kit))
    const flat = await played(one(steps, {}, kit))
    expect(gains(a)).toEqual(gains(flat.a))
  })

  it('goes from one mark to the next, for the notes that are struck on the way', async () => {
    const moves = { 'a.dynamics': ['p', 'ff'] }
    const { a } = await played(
      one(UP, { sections: { A: { bars: 2, play: { a: UP }, moves } } as JsonObject }),
    )
    const all = gains(a)
    // A plain note is as hard as the mark says.
    expect(all[0]).toBeCloseTo(49 / 127, 3)
    expect(all[4]).toBeCloseTo(Math.sqrt(49 * 112) / 127, 3)
    expect(all).toEqual([...all].sort((x, y) => x - y))
  })

  it('follows the marks on drums and on a recording that is struck, which do not grow after it', async () => {
    const moves = { 'a.dynamics': ['p', 'ff'] }
    const song = (play: unknown, sound: string): JsonObject =>
      one(null, { sections: { A: { bars: 1, play: { a: play }, moves } } } as JsonObject, { sound })
    // A fourth of the way from one to the other on the second beat, and half of it on the third.
    const marks = [0, 0.25, 0.5].map((share) => (49 * (112 / 49) ** share) / 127)
    const kit = await played(song({ steps: { kick: 'X...o...x.......' } }, 'drum-kit'))
    const hard = [0.96, 0.42, 0.72]
    gains(kit.a).forEach((gain, i) => expect(gain).toBeCloseTo((hard[i] / 0.72) * marks[i], 2))
    const hit = recording('hit', { seconds: 1.2 })
    const struck = await played(song('x...x...x.......', 'hit'), hit)
    gains(struck.a).forEach((gain, i) => expect(gain).toBeCloseTo(marks[i], 2))
    for (const { a } of [kit, struck]) {
      expect(a.notes).toHaveLength(3)
      expect(a.swell).toBeUndefined()
    }
  })

  it('is the new mark for a note on the beat of a sudden one, and the old one up to there', async () => {
    const play = { notes: 'C4:2 D4:2 | E4:4', hold: 1.04 }
    const moves = {
      'a.dynamics': [
        [0, 'p'],
        [2, 'p'],
        [2, 'ff'],
        [4, 'ff'],
        [4, 'pp'],
      ],
    }
    const song = { sections: { A: { bars: 2, play: { a: play }, moves } } } as JsonObject
    const struck = [49, 112, 33].map((mark) => round(mark / 127))
    const { a } = await played(one(null, song))
    expect(gains(a)).toEqual(struck)
    for (const late of [0, 60, -30]) {
      const more = { feel: { ...STRICT, late } }
      const { a: bow } = await played(
        one(null, { ...song, ...more }, { sound: 'my-bow' }),
        bowed('struck'),
      )
      expect(gains(bow)).toEqual(struck)
      expect(bow.swell, JSON.stringify(more)).toBeUndefined()
    }
  })

  it('is what its own section says for a note that a hand plays early', async () => {
    const sections = {
      A: { bars: 1, play: { a: 'C4:4' }, moves: { 'a.dynamics': ['p', 'p'] } },
      B: { bars: 1, play: { a: 'C4:4' }, moves: { 'a.dynamics': ['ff', 'ff'] } },
    } as JsonObject
    const early = { ...STRICT, late: -20 }
    const { a } = await played(one(null, { sections, form: 'A B', feel: early }))
    expect(times(a)).toEqual([0, 1.98])
    expect(gains(a)).toEqual([round(49 / 127), round(112 / 127)])
    const { a: bow } = await played(
      one(null, { sections, form: 'A B', feel: early }, { sound: 'my-bow' }),
      bowed('struck'),
    )
    // Struck as hard, so neither of them goes anywhere, and the first keeps to its own to its end.
    expect(bow.swell).toBeUndefined()
  })

  it('is heard inside a note that is held by a bow', async () => {
    const sections = {
      A: { bars: 2, play: { a: 'C4:8' }, moves: { 'a.dynamics': ['mp', 'ff'] } },
    } as JsonObject
    const struck = await played(one(null, { sections }, { sound: 'my-bow' }), bowed('struck'))
    expect(gains(struck.a)).toEqual([round(64 / 127)])
    expect(loudAt(struck.a, 0, 3.98)).toEqual([0, 7.3])
    const whole = await played(one(null, { sections }, { sound: 'my-bow' }), bowed('whole'))
    expect(gains(whole.a)).toEqual([0.72])
    expect(loudAt(whole.a, 0, 3.98)).toEqual([-4.6, 2.6])
    // A string that was struck cannot grow.
    const keys = await played(one(null, { sections }, { sound: 'my-bow' }), bowed())
    expect(gains(keys.a)).toEqual([round(64 / 127)])
    expect(keys.a.swell).toBeUndefined()
  })

  it('goes on without a step where one note is held under others', async () => {
    const both = [{ notes: '[C3 G3]:8' }, { notes: 'C4:2 E4:2 | G4:2 C5:2' }]
    const sections = {
      A: { bars: 2, play: { a: both }, moves: { 'a.dynamics': ['p', 'ff'] } },
    } as unknown as JsonObject
    const { a } = await played(one(null, { sections }, { sound: 'my-bow' }), bowed('struck'))
    // One swell goes through all of it, so each of them is struck between the softest mark and the hardest.
    const middle = new Set([round(Math.sqrt(49 * 112) / 127)])
    expect(new Set(gains(a))).toEqual(middle)
    expect(loudAt(a, 0, 1, 3, 3.995)).toEqual([-5.4, -2.7, 2.7, 5.4])
    const back = { A: { ...(sections.A as JsonObject), moves: { 'a.dynamics': ['p', 'ff', 'p'] } } }
    const { a: and } = await played(
      one(null, { sections: back }, { sound: 'my-bow' }),
      bowed('struck'),
    )
    expect(new Set(gains(and))).toEqual(middle)
    expect(loudAt(and, 0, 2, 3.995)).toEqual([-5.4, 5.4, -5.4])
  })

  it('moves what is held, whatever holds it', async () => {
    const sections = {
      A: { bars: 1, play: { a: { hold: 'C3' } }, moves: { 'a.dynamics': ['p', 'p'] } },
      B: { bars: 1, play: { a: { hold: 'C3' } }, moves: { 'a.dynamics': ['f', 'f'] } },
    } as JsonObject
    const { a } = await played(one(null, { sections, form: 'A B' }, { sound: 'my-bow' }), bowed())
    expect(a.held).toHaveLength(1)
    expect(loudAt(a, 1, 1.99, 2.001)).toEqual([-8.1, -8.1, 0.6])
    const loop = recording('loop', { seconds: 2, loop: 'bed' })
    const bed = await played(one(null, { sections, form: 'A B' }, { sound: 'loop' }), loop)
    expect(loudAt(bed.a, 1, 3)).toEqual([-8.1, 0.6])
  })
})

describe('notes on one bow', () => {
  const BOW = { sound: 'my-bow' }
  const LINE = 'C4:1 D4:1 E4:1 F4:1 | G4:1 A4:1 B4:1 C5:1'
  const tied = { notes: LINE, hold: 1.04 }
  const ends = ({ notes }: PlayedPart): number[] => notes.map(({ atSec, durSec }) => atSec + durSec)
  const ties = ({ notes }: PlayedPart): string[] =>
    notes.map(({ slurred, goesOn }) => `${slurred ? '-' : ' '}o${goesOn ? '-' : ' '}`)

  it('end where those begin that go on from them, whatever a hand or the tempo does', async () => {
    const song = (more: JsonObject, section: JsonObject = {}): JsonObject => ({
      ...one(null, { sections: { A: { bars: 2, play: { a: tied }, ...section } } }, BOW),
      ...more,
    })
    for (const [how, document] of Object.entries({
      'as it is written': song({}),
      loose: song({ feel: { ...STRICT, loose: 1 } }),
      late: song({ feel: { ...STRICT, late: 40 } }),
      'ever slower': song({}, { tempo: [160, 40] }),
    })) {
      const { a } = await played(document, bowed('struck'))
      expect(ties(a), how).toEqual([' o-', ...Array.from({ length: 6 }, () => '-o-'), '-o '])
      ends(a)
        .slice(0, -1)
        .forEach((end, i) => expect(end, how).toBeCloseTo(a.notes[i + 1].atSec, 9))
    }
  })

  it('end where those begin that go on from them in any piece, also over the end of one that loops', async () => {
    let tied = 0
    for (let seed = 1; seed <= 100; seed += 1) {
      const document = anyPiece(seed)
      const { a } = await played(document, bowed('struck'))
      const begins = a.notes.filter(({ slurred }) => slurred).map(({ atSec }) => atSec)
      const last = Math.max(...a.notes.map(({ atSec }) => atSec))
      for (const { goesOn, atSec, durSec } of a.notes) {
        // What would begin before the piece does begins with it.
        if (!goesOn || atSec === 0) continue
        tied += 1
        const end = atSec + durSec
        const near = begins.map((sec) => Math.abs(sec - end))
        if (end <= last) expect(Math.min(...near), `piece ${seed} at ${atSec}`).toBeLessThan(1e-9)
        else expect(document.loop, `piece ${seed} at ${atSec}`).toBe(true)
      }
    }
    expect(tied).toBeGreaterThan(300)
  })

  it('end where the first note of a chord begins that is rolled', async () => {
    const play = { notes: '[C4 E4]:2 [D4 F4 A4]:2 | r:4', hold: 1.04 }
    const { a } = await played(one(play, { feel: { ...STRICT, roll: 100 } }, BOW), bowed('struck'))
    expect(times(a)).toEqual([0, 0.1, 1, 1.05, 1.1])
    expect(ends(a).slice(0, 2).map(round)).toEqual([1, 1])
  })

  it('are over at once, and not a round later, where a hand would play both before the piece begins', async () => {
    const play = { notes: 'C4:1/32 D4:127/32', hold: 1.04 }
    const sections = { A: { bars: 1, play: { a: play } } } as JsonObject
    for (const loop of [false, true]) {
      // Those of a string that is struck are not tied, and are over as soon.
      for (const kind of ['struck', undefined] as const) {
        const early = { sections, loop, feel: { ...STRICT, late: -60 } }
        const { a } = await played(one(null, early, BOW), bowed(kind))
        expect(times(a)).toEqual([0, 0])
        expect(lengths(a)[0]).toBeGreaterThan(0)
        expect(lengths(a)[0]).toBeLessThan(0.01)
      }
    }
  })

  it('are none where a string is struck, and go over the start of the next', async () => {
    const { a } = await played(one(tied))
    expect(new Set(ties(a))).toEqual(new Set([' o ']))
    expect(new Set(lengths(a))).toEqual(new Set([0.52]))
  })

  it('begin anew with a section, and are held a little into it', async () => {
    const half = { bars: 1, play: { a: { notes: 'C4:1 D4:1 E4:1 F4:1', hold: 1.04 } } }
    const sections = { A: half, B: half } as JsonObject
    const { a } = await played(one(null, { sections, form: 'A B' }, BOW), bowed('struck'))
    expect(ties(a)).toEqual([...[' o-', '-o-', '-o-', '-o '], ...[' o-', '-o-', '-o-', '-o ']])
    expect(ends(a)[3]).toBeCloseTo(2.02, 9)
  })

  it('go on from a pickup, also over the end of a piece that loops', async () => {
    const section = { bars: 1, pickup: 1, play: { a: { notes: 'A3:1 | C4:2 E4:2', hold: 1.04 } } }
    const sections = { A: section } as JsonObject
    const once = await played(one(null, { sections }, BOW), bowed('struck'))
    expect(ties(once.a)).toEqual([' o-', '-o-', '-o '])
    expect(lengths(once.a)).toEqual([0.5, 1, 1.04])
    const loops = await played(one(null, { sections, loop: true }, BOW), bowed('struck'))
    expect(loops.a.notes.map(({ note }) => note)).toEqual([60, 64, 57])
    expect(ties(loops.a)).toEqual(['-o-', '-o ', ' o-'])
    expect(lengths(loops.a)).toEqual([1, 1.04, 0.5])
  })
})

describe('when a hand comes to it', () => {
  it('is late by as much as the part is, but never before the start', async () => {
    const { a } = await played(one('C4:1 D4:1 r:2 | r:4', { feel: { ...STRICT, late: 30 } }))
    expect(times(a)).toEqual([0.03, 0.53])
    expect(lengths(a)).toEqual([0.5, 0.5])
    const early = await played(one('C4:1 D4:1 r:2 | r:4', { feel: { ...STRICT, late: -30 } }))
    expect(times(early.a)).toEqual([0, 0.47])
    expect(lengths(early.a)).toEqual([0.47, 0.5])
  })

  it('comes at the start of a piece that loops where it is too late for the end of it', async () => {
    const play = { notes: 'C4:3.875 D4:1/8', hold: 1.04 }
    const moves = { 'a.dynamics': ['p', 'f'] }
    const { a } = await played(
      one(
        null,
        {
          ...{ tempo: 240, loop: true, feel: { ...STRICT, late: 60 } },
          sections: { A: { bars: 1, play: { a: play }, moves } } as JsonObject,
        },
        { sound: 'my-bow' },
      ),
      bowed('whole'),
    )
    // The last note is written an eighth of a beat before the end, and the first goes on into it.
    expect(a.notes.map(({ note, atSec }) => [note, round(atSec)])).toEqual([
      [62, 0.02875],
      [60, 0.06],
    ])
    expect(lengths(a)[1]).toBe(0.96875)
    const seconds = (a.swell ?? []).map(({ timeSec }) => timeSec)
    expect(seconds).toEqual([...new Set(seconds)].sort((x, y) => x - y))
    expect(seconds.length).toBeGreaterThan(3)
  })

  it('rolls a chord from its lowest note to its highest, which all end together', async () => {
    const chord = '[G4 C4 E4]:2 D4:2 | r:4'
    const { a } = await played(one(chord, { feel: { ...STRICT, roll: 100 } }))
    expect(a.notes.map(({ note, atSec }) => [note, round(atSec)])).toEqual([
      ...[
        [60, 0],
        [64, 0.05],
        [67, 0.1],
        [62, 1],
      ],
    ])
    expect(a.notes.slice(0, 3).map(({ atSec, durSec }) => round(atSec + durSec))).toEqual([1, 1, 1])
    // A chord that is over before it would be there takes half of its time.
    const short = await played(one('[C4 E4 G4]:.5 r | r:4', { feel: { ...STRICT, roll: 400 } }))
    expect(times(short.a)).toEqual([0, 0.0625, 0.125])
    expect(lengths(short.a)).toEqual([0.25, 0.1875, 0.125])
  })

  it('strums a chord in one stroke, as hard and as early or late as where it strikes it at once', async () => {
    for (const [swing, rhythm] of [
      [0.5, 'x.xxx.x.|x.......'],
      [0.6, 'x.xxx.x.|x.......'],
      // One by itself is no phrase, whatever comes first of its strings.
      [0.5, 'x.......|........'],
    ] as const) {
      const strikes = async (follow: string): Promise<PlayedPart['notes']> => {
        const play = { follow, rhythm, step: 0.5, voices: 3, range: 'C3 C5', velocity: 0.4 }
        const sections = { A: { bars: 2, chords: 'Am | F', play: { a: play } } } as JsonObject
        const feel = { swing, loose: 1, touch: 1, shape: 1, late: 20 }
        return (await played({ parts: { a: PIANO }, sections, feel })).a.notes
      }
      const [chords, strums] = [await strikes('chords'), await strikes('strum')]
      expect(strums).toHaveLength(chords.length)
      const endOf = ({ atSec, durSec }: PlayedPart['notes'][number]): number => atSec + durSec
      for (let from = 0; from < chords.length; from += 3) {
        const [chord, strings] = [chords, strums].map((notes) => notes.slice(from, from + 3))
        const how = `${rhythm} at ${swing}, from note ${from}`
        for (const { note, gain } of chord) {
          const string = strings.find((each) => each.note === note)
          expect(string?.gain, how).toBeCloseTo(gain, 9)
        }
        // They are a twenty-fifth of a beat apart, which goes with the time they have where it swings.
        const beats = (chords[from + 3]?.beat ?? chord[0].beat + 4) - chord[0].beat
        strings.forEach((string, k) => {
          expect(endOf(string), how).toBeCloseTo(endOf(chord[0]), 9)
          expect(string.beat, how).toBeCloseTo(chord[0].beat + k / 25, 9)
          const apart = string.atSec - chord[0].atSec
          expect(apart, how).toBeCloseTo(((k / 25) * chord[0].durSec) / beats, 9)
        })
      }
    }
  })

  it('goes over the strings of a strum in the tempo there is, and never before the start', async () => {
    const strum = async (tempo: unknown, late: number): Promise<number[]> => {
      const play = { follow: 'strum', voices: 3, every: 8 }
      const sections = { A: { bars: 2, chords: 'Am | %', tempo, play: { a: play } } } as JsonObject
      return times((await played({ parts: { a: PIANO }, sections, feel: { ...STRICT, late } })).a)
    }
    expect(await strum(120, 0)).toEqual([0, 0.02, 0.04])
    expect(await strum(120, -30)).toEqual([0, 0, 0.01])
    // From 160 to 40 in eight beats is 15 a beat, so the first of them last the shortest.
    const slower = await strum([160, 40], 0)
    slower.forEach((sec, k) =>
      expect(sec).toBeCloseTo(4 * Math.log(160 / (160 - (15 * k) / 25)), 6),
    )
  })
})

describe('what rings out', () => {
  const beat = { steps: { kick: 'x.......x.......', snare: '....x...........' } }
  const kit = { sound: 'drum-kit' }

  it('is a drum, until that drum is struck again', async () => {
    const { a } = await played(one(beat, {}, kit))
    const of = (key: number): number[] =>
      a.notes.filter(({ note }) => note === key).map(({ durSec }) => round(durSec))
    expect(of(60)).toEqual([1, 1, 1, 8])
    expect(of(62)).toEqual([2, 8])
  })

  it('rings into the next round of a piece that loops', async () => {
    const { a } = await played(one({ steps: { kick: 'x...|' } }, { loop: true }, kit))
    expect(lengths(a)).toEqual([2, 2])
  })

  it('is a recording, which is one thing however it is struck', async () => {
    const hit = recording('hit', { seconds: 1.2 })
    const { a } = await played(one('x...x...........', {}, { sound: 'hit' }), hit)
    expect(times(a)).toEqual([0, 0.5, 2, 2.5])
    expect(lengths(a)).toEqual([0.5, 1.2, 0.5, 1.2])
  })

  it('goes on under the next stroke where it is a thing that rings on, as a cymbal is', async () => {
    const ride = recording('ride', { seconds: 1.2, ringsOn: true })
    const { a } = await played(one('x...x...........', {}, { sound: 'ride' }), ride)
    expect(lengths(a)).toEqual([1.2, 1.2, 1.2, 1.2])
    // A length that is written is a hand that stops it.
    const stopped = await played(one('C4:1 C4:3 | C4:4', {}, { sound: 'ride' }), ride)
    expect(lengths(stopped.a)).toEqual([0.5, 1.2, 1.2])
  })

  it('is let go as written where its notes are written, and is shorter the higher it is', async () => {
    const hit = recording('hit', { seconds: 1.2, note: 60 })
    const { a } = await played(one('C4:1 C4:3 | C5:3 C6:1', {}, { sound: 'hit' }), hit)
    expect(lengths(a)).toEqual([0.5, 1.2, 0.6, 0.3])
  })
})

describe('what is held', () => {
  const song = (...plays: unknown[]): JsonObject => ({
    parts: { a: { sound: 'drone' } },
    sections: Object.fromEntries(
      plays.map((play, i) => ['ABCD'[i], { bars: 1, play: { a: play } } as JsonObject]),
    ),
  })
  const held = ({ held: all }: PlayedPart): unknown[] =>
    all.map(({ atSec, durSec, note, round: goes }) => [
      note,
      atSec,
      durSec,
      ...(goes ? ['round'] : []),
    ])

  it('goes on through every section that holds it, each note by itself', async () => {
    const { a } = await played(
      song({ hold: ['D3', 'A3'] }, { hold: ['D3', 'G3'] }, 'off', { hold: 'D3' }),
    )
    expect(held(a)).toEqual([
      [50, 0, 4],
      [57, 0, 2],
      [55, 2, 2],
      [50, 6, 2],
    ])
  })

  it('goes over the join of a piece that loops, or all the way round it', async () => {
    const over = await played({ ...song({ hold: 'D3' }, 'off', { hold: 'D3' }), loop: true })
    expect(held(over.a)).toEqual([[50, 4, 4]])
    const round = await played({ ...song({ hold: 'D3' }, { hold: 'D3' }), loop: true })
    expect(held(round.a)).toEqual([[50, 0, 4, 'round']])
  })

  it('is a bed for as long as it is asked for, and a recording with an end until then', async () => {
    const plays = [{ hold: true }, { hold: true }, { hold: true }]
    const of = async (sound: PartSound, more: JsonObject = {}): Promise<unknown[]> =>
      held((await played({ ...song(...plays), parts: { a: { sound: 'it' } }, ...more }, sound)).a)
    const bed = recording('it', { seconds: 1.5, loop: 'bed' })
    expect(await of(bed)).toEqual([[60, 0, 6]])
    expect(await of(bed, { loop: true })).toEqual([[60, 0, 6, 'round']])
    // Three seconds reach into the second section and not into the third, which begins it again.
    const sweep = recording('it', { seconds: 3 })
    const twice = [
      [60, 0, 3],
      [60, 4, 2],
    ]
    expect(await of(sweep)).toEqual(twice)
    expect(await of(sweep, { loop: true })).toEqual(twice)
  })

  it('is a loop, which begins again where the tempo or the key is another', async () => {
    const facts = { seconds: 2, tempo: 120, hits: true }
    const loop = recording('it', { seconds: 2, loop: facts })
    const { a } = await played(
      {
        parts: { a: { sound: 'it' } },
        key: 'D minor',
        sections: {
          A: { bars: 1, play: { a: { hold: true } } },
          B: { like: 'A', tempo: 130 },
          C: { like: 'B', key: 'E minor' },
        },
        form: 'A A B C',
      },
      loop,
    )
    expect(a.held.map(({ atSec, bpm, key }) => [round(atSec), bpm, key?.root])).toEqual([
      [0, 120, 2],
      [4, 130, 2],
      [round(4 + 240 / 130), 130, 4],
    ])
  })
})

describe('what follows the chords', () => {
  const song = (play: unknown, second: string): JsonObject => ({
    parts: { a: { sound: 'string-bass' } },
    sections: {
      A: { bars: 1, chords: 'Dm', play: { a: play } } as JsonObject,
      B: { bars: 1, chords: second, play: { a: play } } as JsonObject,
    },
  })

  it('goes on from the chord the section before ended on', async () => {
    const chords = { follow: 'chords', voices: 3, range: ['C3', 'C6'] }
    const { a } = await played({ ...song(chords, 'Bb'), parts: { a: PIANO } })
    const [first, second] = [a.notes.slice(0, 3), a.notes.slice(3)].map((each) =>
      each.map(({ note }) => note),
    )
    // Two of the three notes of D minor are in B flat major, and stay where they are.
    expect(first.filter((note) => second.includes(note))).toHaveLength(2)
  })

  it('walks to the first chord of the section that comes next', async () => {
    const walk = { follow: 'bass', line: 'walk' }
    for (const [chord, root] of [
      ['G', 7],
      ['Bb', 10],
      ['Eb', 3],
    ] as const) {
      const { a } = await played(song(walk, chord))
      const [last, arrives] = [a.notes[3].note, a.notes[4].note]
      expect(arrives % 12).toBe(root)
      expect([1, 2, 7]).toContain(Math.abs(arrives - last))
      expect(a.notes).toHaveLength(8)
    }
  })
})
