// Drums that end each other, as a closed hat ends the open one: for how long
// each stroke of a kit sounds. That is until one is struck which ends it,
// wherever that is written, and else for all of its recording.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlayedPart } from '../piece/perform'
import {
  barOf,
  CLOSED,
  ENDED,
  HATS,
  type Kit,
  KICK,
  kitOf,
  lastsFor,
  OPEN,
  PEDAL,
  PLAIN,
  RINGS_SEC,
  steady,
  strokesOf,
  struckAt,
} from './kit-support'

/** A beat at the tempo of these pieces, in seconds. */
const BEAT = 0.5

/** A bar of a kit in steps: a row for each drum, sixteen to the bar. */
const steps = (rows: Readonly<Record<string, string>>): JsonObject => ({ steps: rows })

/** What the part `kit` plays in a piece with nothing else. */
const played = async (document: JsonObject, kit: Kit): Promise<PlayedPart> =>
  (await strokesOf(document, kit)).kit

const near = (seconds: readonly number[]): unknown[] =>
  seconds.map((sec): unknown => expect.closeTo(sec, 6))

describe('a drum that others end', () => {
  it.each<[string, JsonObject | string]>([
    ['steps', steps({ 'open hat': 'x.......x.......', hat: '....x...........', kick: 'x.......' })],
    [
      'notes',
      {
        notes: [
          [0, 0.25, OPEN, 90],
          [1, 0.25, CLOSED, 90],
          [2, 0.25, OPEN, 90],
        ],
      },
    ],
    ['a line of notes', 'A#2:1 F#2:1 A#2:1 r:1'],
  ])(
    'sounds until one of them is struck, and else to the end of its recording, in %s',
    async (_, play) => {
      const kit = await kitOf()
      const part = await played(barOf(kit, play), kit)
      expect(struckAt(part, OPEN)).toEqual(near([0, 2 * BEAT]))
      expect(lastsFor(part, OPEN)).toEqual(near([BEAT, RINGS_SEC]))
    },
  )

  it('is not ended by a stroke of its own, or by what was struck before it', async () => {
    const kit = await kitOf()
    const rows = steps({ 'open hat': '....x...x...x...', hat: 'x...............' })
    expect(lastsFor(await played(barOf(kit, rows), kit), OPEN)).toEqual(
      near([RINGS_SEC, RINGS_SEC, RINGS_SEC]),
    )
    // Half a thousandth of a second before it is before it.
    const notes = [
      [1, 0.25, CLOSED, 90],
      [1.001, 0.25, OPEN, 90],
    ]
    expect(lastsFor(await played(barOf(kit, { notes }), kit), OPEN)).toEqual(near([RINGS_SEC]))
  })

  it('ends itself where its file says so', async () => {
    const kit = await kitOf([...ENDED.slice(0, 3), `key=${OPEN} group=2 off_by=2`])
    const rows = steps({ 'open hat': 'x...x...........', hat: '..x.............' })
    expect(lastsFor(await played(barOf(kit, rows), kit), OPEN)).toEqual(near([BEAT, RINGS_SEC]))
  })

  it('is one drum with all of its layers, and so is what ends it: what is said of one is said of all', async () => {
    const kit = await kitOf(
      [
        ...[`key=${KICK}`, `key=${CLOSED} hivel=63 group=1`, `key=${CLOSED} lovel=64`],
        ...[`key=${OPEN} hivel=63`, `key=${OPEN} lovel=64 off_by=1`],
      ],
      [...HATS, HATS[3]],
    )
    const notes = [
      [0, 0.25, OPEN, 40],
      [1, 0.25, CLOSED, 110],
    ]
    expect(lastsFor(await played(barOf(kit, { notes }), kit), OPEN)).toEqual(near([BEAT]))
  })

  it('goes with the slowest of its layers, and is another drum on a key that has more of them', async () => {
    const kit = await kitOf(
      [
        ...ENDED.slice(0, 3),
        `lokey=${OPEN} hikey=${OPEN + 1} pitch_keytrack=0`,
        ...[0.2, 0.05].map((sec) => `key=${OPEN + 1} pitch_keytrack=0 off_by=1 off_time=${sec}`),
      ],
      [...HATS, HATS[3], HATS[3]],
    )
    const notes = [
      [0, 0.25, OPEN, 90],
      [0, 0.25, OPEN + 1, 90],
      [1, 0.25, CLOSED, 90],
    ]
    const part = await played(barOf(kit, { notes }), kit)
    expect(lastsFor(part, OPEN + 1)).toEqual(near([BEAT]))
    expect(lastsFor(part, OPEN)[0]).toBeGreaterThan(BEAT + 1)
    expect(part.notes.find(({ note }) => note === OPEN + 1)?.fadeSec).toBe(0.2)
  })

  it('is what is heard of it: a key with no drum plays the one beside it, and counts for that', async () => {
    const [kick, closed, , open] = HATS
    const kit = await kitOf([ENDED[0], ENDED[1], ENDED[3]], [kick, closed, open])
    const notes = [
      [0, 0.25, OPEN, 90],
      // The key of the pedal, where this kit has none: it plays the closed hat, higher than that is.
      [1, 0.25, PEDAL, 90],
      [2, 0.25, OPEN + 1, 90],
      [3, 0.25, CLOSED, 90],
      [4, 0.25, OPEN + 1, 90],
    ]
    const { sections, ...document } = barOf(kit, { notes })
    const { A } = sections as { A: JsonObject }
    const part = await played({ ...document, sections: { A: { ...A, bars: 2 } } }, kit)
    expect(lastsFor(part, OPEN)).toEqual(near([BEAT]))
    expect(lastsFor(part, OPEN + 1)).toEqual(near([BEAT, RINGS_SEC / 2 ** (1 / 12)]))
  })

  it('is heard to the end of its recording, of any length, or of what its file takes of that', async () => {
    const long = steady('Dusty/Hat Open.wav', 1000, 9.5)
    const kick = steady('Dusty/Kick.wav', 250, 11)
    const lasts = async (words = ''): Promise<number[]> => {
      const kit = await kitOf(
        [...ENDED.slice(0, 3), `${ENDED[3]} ${words}`],
        [kick, HATS[1], HATS[2], long],
      )
      const rows = steps({ 'open hat': 'x...............', kick: 'x...............' })
      return lastsFor(await played(barOf(kit, rows), kit), OPEN)
    }
    expect(await lasts()).toEqual(near([9.5]))
    // From a second into it to the end of the third.
    expect(await lasts('offset=48000 end=143999')).toEqual(near([2]))
    // No recording goes on after it has ended.
    expect(await lasts('offset=48000 end=999999')).toEqual(near([8.5]))
  })

  it('leaves the others as they are: each rings until it is struck again', async () => {
    const [kit, plain] = [await kitOf(), await kitOf(PLAIN)]
    const rows = steps({
      'open hat': 'x...............',
      hat: '..x...x.........',
      kick: 'x...x...',
    })
    const [part, before] = [
      await played(barOf(kit, rows), kit),
      await played(barOf(plain, rows), plain),
    ]
    for (const key of [KICK, CLOSED]) expect(lastsFor(part, key)).toEqual(lastsFor(before, key))
    expect(lastsFor(before, OPEN)).not.toEqual(lastsFor(part, OPEN))
  })
})

describe('what is struck in the same moment', () => {
  const together = {
    open: ['open hat', '....x...........'],
    // The second one is what ends it.
    closed: ['hat', '....x.......x...'],
  } as const

  it.each([
    ['the open one', [together.open, together.closed]],
    ['the closed one', [together.closed, together.open]],
  ])('sounds together, also where a hand rolls it, with %s written first', async (_, rows) => {
    // The open hat has the lower key here, so a hand that rolls its chords comes to it before the other.
    const low = 40
    const kit = await kitOf([...ENDED.slice(0, 3), `key=${low} group=2 off_by=1`])
    const feel = { loose: 0, touch: 0, shape: 0, roll: 40 }
    const part = await played(barOf(kit, steps(Object.fromEntries(rows)), { feel }), kit)
    expect(struckAt(part, low)).toEqual(near([BEAT]))
    expect(struckAt(part, CLOSED)).toEqual(near([BEAT + 0.04, 3 * BEAT]))
    expect(lastsFor(part, low)).toEqual(near([2 * BEAT]))
    // Where the piece goes round, the one that was struck with it ends it a round later.
    const late = steps(Object.fromEntries(rows.map(([name]) => [name, '............x...'])))
    const round = await played(barOf(kit, late, { feel, loop: true }), kit)
    expect(lastsFor(round, low)).toEqual(near([4 * BEAT + 0.04]))
  })

  it('does so in two parts as well, also where one of them sits behind the beat', async () => {
    const kit = await kitOf()
    const [open, closed] = [together.open, together.closed].map((row) =>
      steps(Object.fromEntries([row])),
    )
    const late = { sound: kit.id, feel: { loose: 0, late: 25 } }
    for (const parts of [
      { one: { sound: kit.id }, two: late },
      { two: late, one: { sound: kit.id } },
    ]) {
      const sections = { A: { bars: 1, play: { one: open, two: closed } } }
      const { one, two } = await strokesOf({ parts, sections }, kit)
      const hats = struckAt(two, CLOSED)
      expect(hats).toEqual(near([BEAT + 0.025, 3 * BEAT + 0.025]))
      expect(lastsFor(one, OPEN)).toEqual(near([hats[1] - BEAT]))
    }
  })
})

describe('a stroke that ends another', () => {
  const OPENS = steps({ 'open hat': '............x...' })
  const CLOSES = steps({ hat: 'x...............' })

  it('can lie in the next section', async () => {
    const kit = await kitOf()
    const document = {
      parts: { kit: { sound: kit.id } },
      sections: { A: { bars: 1, play: { kit: OPENS } }, B: { bars: 1, play: { kit: CLOSES } } },
      form: 'A B',
    }
    expect(lastsFor(await played(document, kit), OPEN)).toEqual(near([BEAT]))
  })

  it('can lie in another part that plays the same kit, and in no part that plays another', async () => {
    const kit = await kitOf()
    const other = await kitOf(ENDED, [...HATS.slice(0, 3), steady('Dusty/Hat Open.wav', 900, 2)])
    const lasts = async (sound: string) => {
      const parts = { open: { sound: kit.id }, closed: { sound } }
      const sections = {
        A: { bars: 1, play: { open: OPENS, closed: { hold: 'C2' } } },
        B: { bars: 1, play: { closed: CLOSES } },
      }
      return lastsFor((await strokesOf({ parts, sections, form: 'A B' }, kit, other)).open, OPEN)
    }
    expect(await lasts(kit.id)).toEqual(near([BEAT]))
    expect(await lasts(other.id)).toEqual(near([RINGS_SEC]))
  })

  it('is the first of all that are struck after it, whichever part that is in', async () => {
    const kit = await kitOf()
    const parts = Object.fromEntries(
      ['open', 'late', 'soon'].map((name) => [name, { sound: kit.id }]),
    )
    const play = {
      open: steps({ 'open hat': 'x...............' }),
      late: steps({ hat: '............x...' }),
      soon: steps({ hat: '....x...x.......' }),
    }
    const { open } = await strokesOf({ parts, sections: { A: { bars: 1, play } } }, kit)
    expect(lastsFor(open, OPEN)).toEqual(near([BEAT]))
  })

  it.each<[string, JsonObject]>([
    ['swings', { feel: { loose: 0, swing: 0.62, grid: 0.25 } }],
    ['is loose', { feel: { loose: 1 } }],
    ['slows down', { tempo: [140, 80] }],
  ])('ends it when it is played, where the kit %s', async (_, { tempo, ...how }) => {
    const kit = await kitOf()
    const rows = steps({ 'open hat': 'x...x.....x.....', hat: '.x.....x.....x..' })
    const { sections, ...document } = barOf(kit, rows, how)
    const { A } = sections as { A: JsonObject }
    const part = await played(
      { ...document, sections: { A: { ...A, ...(tempo && { tempo }) } } },
      kit,
    )
    const [opens, hats] = [struckAt(part, OPEN), struckAt(part, CLOSED)]
    expect(lastsFor(part, OPEN)).toEqual(near(hats.map((sec, i) => sec - opens[i])))
    // And that is not where it is written.
    const written = [1, 7, 13].map((step) => (step * BEAT) / 4)
    expect(Math.max(...hats.map((sec, i) => Math.abs(sec - written[i])))).toBeGreaterThan(0.002)
  })

  it('ends it when it is played, where a pianist beside the kit holds the beat back', async () => {
    const kit = await kitOf()
    const phrase = 'C4:1 D4:1 E4:1 F4:1 | G4:1 A4:1 G4:1 F4:1 | E4:1 F4:1 E4:1 D4:1 | C4:3 r:1'
    // More than a bar lies between the two, where a kit keeps no time. The phrase ends there.
    const hats = [
      [11, 0.25, OPEN, 90],
      [16, 0.25, CLOSED, 90],
    ]
    const document = {
      performing: true,
      parts: { kit: { sound: kit.id }, tune: { sound: 'felt-piano', role: 'lead' } },
      sections: {
        A: { bars: 8, play: { kit: { notes: hats }, tune: `${phrase} | ${phrase}` } },
      },
    }
    const part = await played(document, kit)
    const lasts = struckAt(part, CLOSED)[0] - struckAt(part, OPEN)[0]
    expect(lastsFor(part, OPEN)).toEqual(near([lasts]))
    expect(lasts).toBeGreaterThan(5 * BEAT + 0.1)
    expect(lasts).toBeLessThan(RINGS_SEC)
  })

  it('comes round again in a piece that loops', async () => {
    const kit = await kitOf()
    const lasts = async (rows: JsonObject) =>
      lastsFor(await played(barOf(kit, rows, { loop: true }), kit), OPEN)
    expect(await lasts(steps({ 'open hat': '............x...', hat: 'x...............' }))).toEqual(
      near([BEAT]),
    )
    // What is struck with it ends it a round later.
    const both = steps({ 'open hat': '....x...........', hat: '....x...........' })
    expect(await lasts(both)).toEqual(near([4 * BEAT]))
  })

  it('ends what is held, and what is held ends others where it begins', async () => {
    const kit = await kitOf()
    const heldFor = async (...lines: JsonObject[]) => {
      const document = barOf(kit, [{ hold: 'A#2' }, ...lines] as unknown as JsonObject)
      return (await played(document, kit)).held.map(({ durSec }) => durSec)
    }
    // It is held for the bar it is written in, and what begins together with it does not end it.
    expect(await heldFor(CLOSES)).toEqual(near([4 * BEAT]))
    expect(await heldFor(steps({ hat: 'x.......x.......' }))).toEqual(near([2 * BEAT]))
    const sections = {
      A: { bars: 1, play: { kit: OPENS } },
      B: { bars: 1, play: { kit: { hold: 'F#2' } } },
    }
    const document = { parts: { kit: { sound: kit.id } }, sections, form: 'A B' }
    expect(lastsFor(await played(document, kit), OPEN)).toEqual(near([BEAT]))
  })
})

describe('a drum that was let go before the one that ends it is struck', () => {
  // The first of two bars holds the open hat, and the closed one comes so many beats after it.
  const goesIn = async (afterBeats: number, release: number): Promise<number | undefined> => {
    const kit = await kitOf()
    const document = {
      parts: { kit: { sound: kit.id, params: { release } } },
      sections: {
        A: { bars: 1, play: { kit: { hold: 'A#2' } } },
        B: { bars: 1, play: { kit: { notes: [[afterBeats, 0.25, CLOSED, 90]] } } },
      },
      form: 'A B',
    }
    const [{ durSec, fadeSec }] = (await played(document, kit)).held
    expect(durSec).toBeCloseTo(4 * BEAT, 6)
    return fadeSec
  }

  it('is gone by then, and not much sooner', async () => {
    const atOnce = (await goesIn(0, 4)) ?? 0
    expect(atOnce).toBeGreaterThanOrEqual(0.008)
    expect(atOnce).toBeLessThanOrEqual(0.03)
    for (const beats of [0.01, 0.1, 1, 3]) {
      const goneIn = ((await goesIn(beats, 4)) ?? 0) / (beats * BEAT + atOnce)
      expect(goneIn).toBeLessThanOrEqual(1)
      expect(goneIn).toBeGreaterThan(0.5)
    }
  })

  it('goes in one of a few times, since each other one takes a sampler', async () => {
    const times = new Set<number | undefined>()
    for (let beats = 0; beats < 3.9; beats += 0.1) times.add(await goesIn(beats, 4))
    // Each is twice as long as the one before it, from what one takes at once to the 4 s of the part.
    expect(times.size).toBeLessThanOrEqual(8)
  })

  it('goes as it does without that where it is gone by then anyway', async () => {
    expect(await goesIn(1, 0.4)).toBeUndefined()
    expect(await goesIn(0.5, 0.4)).toBeLessThan(0.4)
  })
})

describe('a kit whose keys have no names of drums', () => {
  const DOORS = ['Door Slam', 'Door Latch', 'Door Knock', 'Door Creak'].map((name, i) => ({
    ...HATS[i],
    path: `Doors/${name}.wav`,
  }))
  const doors = () =>
    kitOf(
      ENDED.map((words) => `pitch_keytrack=0 ${words}`),
      DOORS,
      'Old Doors',
    )
  const knocks = {
    notes: [
      [0, 0.5, OPEN, 90],
      [1, 0.5, CLOSED, 90],
      [2, 0.5, OPEN, 90],
    ],
  }

  it('does the same, however long its notes are written', async () => {
    const kit = await doors()
    const part = await played(barOf(kit, knocks), kit)
    expect(part.part.sound.drums).toBeUndefined()
    expect(lastsFor(part, OPEN)).toEqual(near([BEAT, RINGS_SEC]))
    expect(lastsFor(part, CLOSED)).toEqual(near([0.5 * BEAT]))
  })

  it('does it under a pedal that is down', async () => {
    const kit = await doors()
    const part = await played(barOf(kit, knocks, { part: { pedal: 'bars' } }), kit)
    expect(part.pedal).toBeDefined()
    expect(lastsFor(part, OPEN)).toEqual(near([BEAT, RINGS_SEC]))
  })
})

describe('how long a recording lasts that goes by at another speed', () => {
  const OPENS = steps({ 'open hat': 'x...............' })

  it('is twice as long an octave lower, also where it is only on its way there', async () => {
    const kit = await kitOf()
    const octaves: JsonObject[] = [{ tune: -12 }, { tune: -11, fine: -100 }]
    for (const params of octaves) {
      const lower = await played(barOf(kit, OPENS, { part: { params } }), kit)
      expect(lastsFor(lower, OPEN)).toEqual(near([2 * RINGS_SEC]))
    }
    const { parts, sections } = barOf(kit, OPENS) as {
      parts: JsonObject
      sections: { A: JsonObject }
    }
    const moves = { 'kit.tune': [0, -12] }
    const falling = await played({ parts, sections: { A: { ...sections.A, moves } } }, kit)
    // It is held for as long as it can take at the lowest that it comes to.
    expect(lastsFor(falling, OPEN)).toEqual(near([2 * RINGS_SEC]))
    // And so where its part falls over the whole piece.
    const part = { moves: { tune: [0, -12] } }
    expect(lastsFor(await played(barOf(kit, OPENS, { part }), kit), OPEN)).toEqual(
      near([2 * RINGS_SEC]),
    )
  })

  it('is no longer than it was where it goes round, and until it is ended', async () => {
    const round = `key=${OPEN} group=2 off_by=1 loop_mode=loop_continuous loop_start=48000 loop_end=95999`
    const kit = await kitOf([...ENDED.slice(0, 3), round])
    const plain = await kitOf([...PLAIN.slice(0, 3), round.replace(' group=2 off_by=1', '')])
    const lasts = async (rows: JsonObject, of: Kit) =>
      lastsFor(await played(barOf(of, rows), of), OPEN)
    expect(await lasts(OPENS, kit)).toEqual(await lasts(OPENS, plain))
    const ended = steps({ 'open hat': 'x...............', hat: '....x...........' })
    expect(await lasts(ended, kit)).toEqual(near([BEAT]))
  })
})
