// A wind, a singer and one bow sound one note at a time, also where what they play
// was recorded: where each note of such a part ends, and whose parts are such.
// How that comes out is in the tests of its sound.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject, type JsonValue } from '../../core/json'
import { planMusic } from '../game/phrases'
import { contentOf } from '../game/piece-source'
import { timelineOf } from '../piece/clock'
import { type InstrumentSound, type PartSound, type Piece } from '../piece/format'
import { hasOneVoice } from '../piece/one-voice'
import { perform, type PlayedNote } from '../piece/perform'
import { pieceOf, STRICT } from './piece-support'

/** How long an instrument of these tests takes to let a note go, in seconds. */
const LETS_GO = 0.8
/** How long a note takes that the next one takes over from. */
const SOON = 0.15
/** How long it takes where what takes over comes up slowly. */
const UNDER_SLOW = 0.7
/** How long one takes that ends so many seconds before that: it is 12 dB down when one is that ends there. */
const soonAfter = (restSec: number): number => SOON + 5 * restSec

/** The one key of it whose recording comes up slowly, and how many seconds that takes, as all of the others take. */
const SLOW = 69
const CLIMBS = { slow: 0.25, soon: 0.23 }

/** An instrument of recordings that a wind plays, of which none is ever read. */
const recorded = (over: Partial<PartSound> = {}): PartSound => ({
  ...{ id: 'a-reed', name: 'A reed', role: 'lead', hand: 'winds' },
  plays: {
    kind: 'instrument',
    patch: {
      ...{ id: 'a-reed', name: 'A reed', category: 'instrument', description: '', effects: [] },
      instrument: { deviceId: 'zone-sampler', params: { release: LETS_GO } },
    },
    zones: () => Promise.resolve([]),
  },
  ...over,
})

/** The same, of which one key comes up slowly. */
const slowly = (): PartSound => {
  const { plays, ...sound } = recorded()
  const climbs: InstrumentSound['climbs'] = (notes) =>
    notes.map(({ note }) => (note === SLOW ? CLIMBS.slow : CLIMBS.soon))
  return { ...sound, plays: { ...(plays as InstrumentSound), climbs } }
}

interface Asked {
  readonly sound?: PartSound
  readonly performing?: JsonValue
  readonly part?: JsonObject
  readonly section?: JsonObject
  readonly loop?: boolean
  readonly bars?: number
}

/** A piece of one part that plays this at 120 beats a minute. */
function pieceOn(
  play: JsonValue,
  { sound = recorded(), performing = true, part, section, loop = false, bars = 2 }: Asked = {},
): Promise<Piece> {
  const document: JsonObject = {
    loop,
    parts: { it: { sound: sound.id, performing, feel: STRICT, ...part } },
    sections: { A: { bars, play: { it: play }, ...section } },
  }
  return pieceOf(document, sound)
}

/** What that part plays. */
async function playedOn(play: JsonValue, asked?: Asked) {
  const piece = await pieceOn(play, asked)
  return perform(piece, timelineOf(piece))[0]
}

const notesOf = async (play: JsonValue, asked?: Asked): Promise<readonly PlayedNote[]> =>
  (await playedOn(play, asked)).notes

/** The same where a document says that more than one plays it. */
const byMany = { performing: { solo: false } }
const endOf = ({ atSec, durSec }: PlayedNote): number => atSec + durSec
const LINE = 'D4:1 F4 A4 G4 | F4:.5 E4 D4:1 C4:2'

describe('a line of a player who has one voice', () => {
  it('has each note end where the next one is struck, and go soon', async () => {
    const [notes, held] = [await notesOf(LINE), await notesOf(LINE, byMany)]
    expect(notes).toHaveLength(8)
    notes.slice(0, -1).forEach((note, i) => {
      expect(endOf(note)).toBeCloseTo(notes[i + 1].atSec, 9)
      expect(note.fadeSec).toBe(SOON)
      // A hand holds it on for longer than that where many play.
      expect(endOf(held[i])).toBeGreaterThan(notes[i + 1].atSec + 0.05)
      expect(held[i].fadeSec).toBeUndefined()
    })
    // Nothing comes after the last one, and all else of them is as it was.
    expect(notes.at(-1)).toEqual(held.at(-1))
    const written = notes.map((note, i) => ({ ...note, durSec: held[i].durSec }))
    written.forEach((note, i) => expect({ ...note, fadeSec: undefined }).toEqual(held[i]))
  })

  it('is the same where a note is tied to the next, and where it is written to be as long as it is', async () => {
    for (const hold of [1, 1.04, 1.5]) {
      const notes = await notesOf(
        { notes: 'D4:1 D4 A4 G4', hold },
        { performing: { length: 0 }, bars: 1 },
      )
      notes.slice(0, -1).forEach((note, i) => {
        expect(endOf(note)).toBeCloseTo(notes[i + 1].atSec, 9)
        expect(note.fadeSec).toBe(SOON)
      })
    }
  })

  it('is the same in a pickup, which is written before the first beat of its section', async () => {
    const notes = await notesOf('A4:.5 G4:.5 | F4:2 E4:2', { section: { pickup: 1 }, bars: 1 })
    expect(notes.map(({ note }) => note)).toEqual([69, 67, 65, 64])
    notes.slice(0, -1).forEach((note, i) => {
      expect(endOf(note)).toBeCloseTo(notes[i + 1].atSec, 9)
      expect(note.fadeSec).toBe(SOON)
    })
  })

  it('is the same in a trill, however far a hand strays from its beats', async () => {
    const trill = Array.from({ length: 64 }, (_, i) => [i / 8, 1 / 8, 74 + 2 * (i % 2), 80])
    const notes = await notesOf({ notes: trill }, { part: { feel: { loose: 1 } } })
    const places = notes.slice(1).map(({ atSec }, i) => atSec - notes[i].atSec)
    expect(Math.min(...places)).toBeLessThan(0.67 * Math.max(...places))
    notes.slice(0, -1).forEach((note, i) => {
      expect(endOf(note)).toBeCloseTo(notes[i + 1].atSec, 9)
      expect(note.fadeSec).toBe(SOON)
    })
  })

  it('leaves a note as short as it is written, and has it go sooner only where it would be heard under the next', async () => {
    const goes = async (hold: number): Promise<(number | undefined)[]> => {
      const asked = { notes: 'D4:1 F4 A4 G4', hold }
      const notes = await notesOf(asked, { performing: { length: 0 }, bars: 1 })
      const by = await notesOf(asked, { performing: { length: 0, solo: false }, bars: 1 })
      expect(notes.map(endOf)).toEqual(by.map(endOf))
      return notes.slice(0, -1).map(({ fadeSec }) => fadeSec)
    }
    // They end a quarter of a second before the next, a tenth of one, and as it is struck.
    const all = (sec: number | undefined): unknown[] =>
      Array.from({ length: 3 }, () =>
        sec === undefined ? sec : (expect.closeTo(sec, 9) as unknown),
      )
    expect(await goes(0.5)).toEqual(all(undefined))
    expect(await goes(0.8)).toEqual(all(soonAfter(0.1)))
    expect(await goes(1)).toEqual(all(SOON))
  })

  it('has a time of its own for each note, however unlike they are', async () => {
    const random = seededRandom(3, 'lengths of a test')
    const written = Array.from({ length: 64 }, (_, i) => [
      ...[i / 2, (0.2 + random()) / 2, 60 + (i % 5), 80],
    ])
    const notes = await notesOf({ notes: written }, { performing: { length: 0 }, bars: 8 })
    const fades = notes.slice(0, -1).map((note, i) => {
      const own = soonAfter(notes[i + 1].atSec - endOf(note))
      // Those that end long before the next go as their instrument has it, as the last of them does.
      if (own < LETS_GO) expect(note.fadeSec).toBeCloseTo(own, 9)
      else expect(note.fadeSec).toBeUndefined()
      return note.fadeSec
    })
    expect(new Set(fades).size).toBeGreaterThan(20)
    expect(notes.at(-1)?.fadeSec).toBeUndefined()
  })

  it('takes longer to go before a recording that comes up slowly, and ends at the same moment', async () => {
    const [notes, soon] = [await notesOf(LINE, { sound: slowly() }), await notesOf(LINE)]
    expect(notes.filter(({ note }) => note === SLOW)).toHaveLength(1)
    notes.slice(0, -1).forEach((note, i) => {
      expect(note.durSec).toBe(soon[i].durSec)
      expect(note.fadeSec).toBe(notes[i + 1].note === SLOW ? UNDER_SLOW : SOON)
    })
    // One that is over well before that goes as its instrument has it.
    const [short] = await notesOf('D4:.8 r:.2 A4:1 G4:2', {
      ...{ sound: slowly(), performing: { length: 0 }, bars: 1 },
    })
    expect(short.fadeSec).toBeUndefined()
  })

  it('takes longer before a slow one only where it is held until about when that is struck', async () => {
    const goesIn = async (play: string): Promise<number | undefined> => {
      const asked = { sound: slowly(), performing: { length: 0 }, bars: 1 }
      return (await notesOf(play, asked))[0].fadeSec
    }
    // It is let go a fiftieth of a second before that, and a twentieth.
    expect(await goesIn('D4:.96 r:.04 A4:1 G4:2')).toBe(UNDER_SLOW)
    expect(await goesIn('D4:.9 r:.1 A4:1 G4:2')).toBeUndefined()
  })

  it('takes that long before a slow one also where its instrument lets go sooner than that', async () => {
    const { plays, ...sound } = slowly()
    const { patch, ...others } = plays as InstrumentSound
    const instrument = { deviceId: 'zone-sampler', params: { release: 0.3 } }
    const quick = { ...sound, plays: { ...others, patch: { ...patch, instrument } } }
    const [before, slow] = await notesOf('D4:2 A4 | F4:4', { sound: quick })
    expect([before.fadeSec, slow.fadeSec]).toEqual([UNDER_SLOW, SOON])
  })

  it('goes soon before a chord of which one recording comes up at once', async () => {
    const [before] = await notesOf('D4:2 [A4 C5]', { sound: slowly() })
    expect(before.fadeSec).toBe(SOON)
  })

  it('goes round to a recording that comes up slowly as well', async () => {
    const piece = await pieceOn('A4:1 F4 D4 G4', {
      ...{ loop: true, bars: 1, performing: { length: 0 } },
      sound: slowly(),
    })
    const [{ notes }] = perform(piece, timelineOf(piece))
    expect(notes.map(({ fadeSec }) => fadeSec)).toEqual([SOON, SOON, SOON, UNDER_SLOW])
  })

  it.each<[string, Asked]>([
    ['sets how long it rings on', { part: { params: { release: 0.5 } } }],
    ['sets that to what it is anyway', { part: { params: { release: LETS_GO } } }],
    ['moves that', { section: { moves: { 'it.zone-sampler.release': [0.3, 1] } } }],
  ])(
    'rings on as its piece has it where that %s, and ends where the next is struck',
    async (_, asked) => {
      const [notes, soon] = [await notesOf(LINE, asked), await notesOf(LINE)]
      expect(notes.map(({ fadeSec }) => fadeSec)).toEqual(notes.map(() => undefined))
      expect(notes.map(endOf)).toEqual(soon.map(endOf))
    },
  )

  it('goes as the file of its instrument says where one of its notes ends another', async () => {
    const stops = new Map([[62, { by: new Set([65]), fadeSec: 0.03, wholeSec: Infinity }]])
    const [first, second] = await notesOf('D4:1 F4 A4 G4', { sound: recorded({ stops }), bars: 1 })
    expect(first.fadeSec).toBe(0.03)
    expect(second.fadeSec).toBe(SOON)
  })

  it('goes round where its piece does, from the last note over to the first', async () => {
    // A hand takes a breath at the end of a phrase, where it does anything to the lengths of its notes.
    const piece = await pieceOn(LINE, { loop: true, performing: { length: 0 } })
    const timeline = timelineOf(piece)
    const [{ notes }] = perform(piece, timeline)
    const last = notes[notes.length - 1]
    expect(endOf(last)).toBeCloseTo(notes[0].atSec + timeline.seconds, 9)
    expect(last.fadeSec).toBe(SOON)
  })

  it('goes over from the last note to the first in a game, where every piece goes round', async () => {
    // Nobody slows down for an end there, so nobody does here.
    const steady = { performing: { bend: 0, close: 0 } }
    const { played, seconds } = await planMusic(await pieceOn(LINE, steady))
    const [{ notes }] = played
    const last = notes[notes.length - 1]
    expect(endOf(last)).toBeCloseTo(notes[0].atSec + seconds, 9)
    expect(last.fadeSec).toBe(SOON)
    // All others are as the piece has them.
    expect(notes.slice(0, -1)).toEqual((await notesOf(LINE, steady)).slice(0, -1))
  })
})

describe('what is written to sound together', () => {
  it.each<[string, JsonValue]>([
    ['chords', '[D4 F4]:1 [E4 G4] [F4 A4] [D4 F4]'],
    ['two lines', ['D4:1 E4 F4 G4', 'A4:1 B4 C5 D5']],
    ['a note under every other', ['D4:4', { notes: [[0, 4, 69, 80]] }]],
  ])('is left as it is: %s', async (_, play) => {
    expect(await notesOf(play)).toEqual(await notesOf(play, byMany))
  })

  it('is left as it is under a line, of which each note still ends where the next is struck', async () => {
    const play = ['D3:4', 'r:1 A4 B4 C5']
    const [low, ...notes] = await notesOf(play, { bars: 1 })
    expect(low).toEqual((await notesOf(play, { ...byMany, bars: 1 }))[0])
    expect(notes.slice(0, -1).map(endOf)).toEqual(
      notes.slice(1).map(({ atSec }): unknown => expect.closeTo(atSec, 9)),
    )
  })

  it('is left as it is under another line for all of its time, however late that begins', async () => {
    // The second line comes in for the last beat of a note of four, and for the last third of one of three.
    for (const [play, low] of [
      [['D4:4 | D4:4', 'r:3 A4:1 | r:3 F4:1'], 62],
      [['C5:3 B4:1 | C5:3 B4:1', 'r:2 G4:2 | r:2 G4:2'], 72],
    ] as const) {
      const its = async (asked?: Asked): Promise<readonly PlayedNote[]> =>
        (await notesOf([...play], asked)).filter(({ note }) => note === low)
      expect(await its()).toHaveLength(2)
      expect(await its()).toEqual(await its(byMany))
    }
  })

  it('is left as it is in a strum, which is one stroke over several strings', async () => {
    const strum = (performing: JsonObject) =>
      notesOf({ follow: 'strum' }, { performing, section: { chords: 'Dm | Gm' } })
    const notes = await strum({})
    expect(new Set(notes.map(({ beat }) => beat)).size).toBeGreaterThan(4)
    expect(notes).toEqual(await strum({ solo: false }))
  })

  it('has one note before it end where the first of its notes is struck, also where it is rolled', async () => {
    const rolled = { bars: 1, part: { feel: { ...STRICT, roll: 80 } } }
    const [before, ...chord] = await notesOf('D4:1 [F4 A4 C5]:1 r:2', rolled)
    const struck = chord.map(({ atSec }) => atSec)
    expect(Math.max(...struck) - Math.min(...struck)).toBeGreaterThan(0.05)
    expect(endOf(before)).toBeCloseTo(Math.min(...struck), 9)
  })

  it('is left as it is where a recording is cut into pieces, of which none is a note or ends one', async () => {
    const loop = { seconds: 2, tempo: 120, beats: 4, hits: true }
    const takes = () => Promise.resolve([])
    const sound = recorded({ plays: { kind: 'recording', seconds: 2, note: 60, loop, takes } })
    const its = async (solo: boolean): Promise<readonly PlayedNote[]> => {
      const it = { sound: sound.id, performing: { solo, length: 0 }, feel: STRICT }
      const sections = {
        A: { bars: 1, play: { it: { notes: 'C4:4', hold: 1.2 } } },
        B: { bars: 1, play: { it: { cut: '0-1 2-3 1-2 3-4' } } },
      }
      const piece = await pieceOf({ parts: { it }, sections, form: ['A', 'B'] }, sound)
      return perform(piece, timelineOf(piece))[0].notes
    }
    const [note, ...pieces] = await its(true)
    expect(note.cut).toBeUndefined()
    expect(pieces.map(({ cut }) => cut !== undefined)).toEqual([true, true, true, true])
    expect([note, ...pieces]).toEqual(await its(false))
  })

  it('has one note before it end where it is struck', async () => {
    const [first, ...chord] = await notesOf('D4:2 [E4 G4]')
    expect(endOf(first)).toBeCloseTo(Math.min(...chord.map(({ atSec }) => atSec)), 9)
  })
})

describe('who has one voice', () => {
  const strings: Partial<PartSound> = { hand: 'strings' }
  it.each<[string, boolean, Partial<PartSound>, Asked]>([
    ['a wind', true, {}, {}],
    ['a wind that the document names', true, { hand: undefined }, { performing: 'winds' }],
    ['several winds, by what they are called', false, { players: 'many' }, {}],
    ['several winds, by the document', false, {}, { performing: { solo: false } }],
    ['strings, of which nobody knows how many they are', false, strings, {}],
    ['one bow, by what it is called', true, { ...strings, players: 'one' }, {}],
    ['one bow, by the document', true, strings, { performing: { hand: 'strings', solo: true } }],
    [
      'a section, by the document',
      false,
      { ...strings, players: 'one' },
      { performing: { solo: false } },
    ],
    ['a wind that nobody performs', false, {}, { performing: false }],
    ['a wind that a foot has ring on', false, {}, { part: { pedal: 'bars' } }],
    ['a wind with a foot in one section', false, {}, { section: { pedal: { it: 'bars' } } }],
    ['a wind whose foot is off', true, {}, { part: { pedal: 'off' } }],
    ['keys, whatever is said of them', false, { hand: 'keys' }, { performing: { solo: true } }],
    ['a kit, whatever is said of it', false, { drums: { kick: 60 } }, { performing: 'winds' }],
  ])('is told of %s: %s', async (_, is, over, asked) => {
    expect(hasOneVoice(await playedOn('C4:1', { ...asked, sound: recorded(over) }))).toBe(is)
  })

  it('is told of a single recording as well, and of no instrument that is computed', async () => {
    const one = recorded({
      plays: { kind: 'recording', seconds: 2, note: 60, takes: () => Promise.resolve([]) },
    })
    expect(hasOneVoice(await playedOn('C4:1', { sound: one }))).toBe(true)
    for (const id of ['clarinet', 'flute', 'horns']) {
      const played = await playedOn('C4:1', { part: { sound: id } })
      expect(played.part.sound).toMatchObject({ id, plays: { kind: 'instrument' } })
      expect(hasOneVoice(played)).toBe(false)
    }
  })
})

describe('what a game knows a piece by that it was given before', () => {
  it('says which parts one player performs, and is what it was where none is such', async () => {
    expect(contentOf(await pieceOn(LINE))).toMatchObject({ alone: ['it'] })
    for (const asked of [byMany, { performing: false }]) {
      expect(contentOf(await pieceOn(LINE, asked))).not.toHaveProperty('alone')
    }
    // Nor is anything new said of a part of several that sets how long its notes ring on.
    const set = await pieceOn(LINE, { ...byMany, part: { params: { release: 0.5 } } })
    expect(JSON.stringify(contentOf(set))).not.toContain('ringsAsSaid')
  })
})
