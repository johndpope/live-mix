// An instrument of a person's library as a part of a piece, from the notes that
// are written to what is heard of them: each when it is written and as loud as
// it is, and with no hole between two on one bow. Its recordings are made here,
// as uneven and as slow to speak as those of a real one are.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { ParamLane } from '../../core/automation/ParamLane'
import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type LibraryInstrument, type SoundFamily } from '../../library/types'
import { type PartSound } from '../piece/format'
import { shelfSound } from '../piece/shelf'
import { readied } from '../piece/shelf-ready'
import { workOf } from '../piece/work'
import { RATE } from './context-support'
import {
  bowed,
  type Bowing,
  inLibrary,
  KEYS,
  lateness,
  levelAt,
  line,
  partOf,
  type Played,
  played,
  readyFor,
  type Recorded,
  soundingOf,
  soundOf,
  soundOfStrings,
  strings,
  toneAt,
  workFor,
  type Written,
} from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

// --- From a note to what is heard ---------------------------------------------------

describe('a recorded instrument that is made ready', () => {
  it('is heard when it is written and as loud, from the first note of the piece on', async () => {
    const sound = await soundOfStrings()
    // Each with silence around it: long and short ones, soft and hard, and every recording there is.
    const { notes, left } = await played(
      sound,
      'C3:2 r:2 | E4:1 r:3 | Ab3:0.5 r:3.5 | C4:2@40 r:2 | E3:1@40 r:3 | E5:2 r:2',
    )
    expect(notes).toHaveLength(6)
    for (const note of notes) {
      expect(Math.abs(lateness(left, note)), `the note at ${note.atSec}`).toBeLessThan(0.015)
    }
    const loud = notes.map(({ atSec, durSec, gain }) => ({
      ...{ gain, db: levelAt(left, atSec + durSec * 0.6, durSec * 0.3) },
    }))
    const [soft, plain] = [40 / 127, notes[0].gain].map((gain) =>
      loud.flatMap((each) => (Math.abs(each.gain - gain) < 1e-6 ? [each.db] : [])),
    )
    expect([soft.length, plain.length]).toEqual([2, 4])
    // The recordings are up to 13 dB apart.
    expect(spread(soft)).toBeLessThan(2)
    expect(spread(plain)).toBeLessThan(2)
    // Half as hard is 9 dB softer.
    const softer = 30 * Math.log10(notes[0].gain / (40 / 127))
    expect(Math.abs(Math.min(...plain) - Math.min(...soft) - softer)).toBeLessThan(2)
  })

  it('is heard when it is written in a piece that loops, over its end as well', async () => {
    const sound = await soundOfStrings()
    // It rests longest after its first note, or before that.
    for (const play of [
      'C4:1 r:3 | E4:2 r:2 | G4:1 r:1 E5:1 r:1',
      'C4:1 r:1 E4:1 r:1 | G4:1 r:3 | r:4',
    ]) {
      const { notes, left } = await played(sound, play, { loop: true })
      expect(left).toHaveLength(6 * RATE)
      for (const note of notes) {
        expect(Math.abs(lateness(left, note)), `the note at ${note.atSec}`).toBeLessThan(0.015)
      }
      // The bow before the first of them is heard at the end of the round, as that of any other is before its note.
      const [first, second] = notes.map(({ atSec }) => levelAt(left, atSec - 0.1, 0.08))
      expect(Math.abs(first - second)).toBeLessThan(1)
    }
  })

  it('is heard when it is written as well in strokes that are over by themselves', async () => {
    const sound = await soundOfStrings({ before: 0.08, climb: 0.02, seconds: 0.6 })
    const { notes, left } = await played(sound, 'r:1 C4:1 r:2 | E4:1 r:3')
    for (const note of notes) {
      expect(Math.abs(lateness(left, note)), `the note at ${note.atSec}`).toBeLessThan(0.015)
    }
  })

  it('is heard when it is written and as loud as well where its part tunes it', async () => {
    const sound = await soundOfStrings({ climb: 0.4 })
    for (const tune of [-12, 12]) {
      const { notes, left } = await played(sound, 'r:4 | C4:4 | r:4 | C4:1 r:3', {
        part: { params: { tune } },
      })
      for (const note of notes) {
        const what = `${note.durSec} s, tuned by ${tune}`
        expect(Math.abs(lateness(left, note)), what).toBeLessThan(0.015)
        // Its bow goes by at another speed as well, and is not heard for longer than that of any other.
        expect(levelAt(left, note.atSec - 0.3, 0.13), what).toBeLessThan(-100)
      }
      const [long, short] = notes.map(({ atSec }) => atSec)
      const full = levelAt(left, long + 0.9, 0.4)
      expect(Math.abs(levelAt(left, short + 0.05, 0.45) - full), `by ${tune}`).toBeLessThan(2)
    }
    const begins = async (params: JsonObject): Promise<number> =>
      (await partOf(sound, 'r:2 C4:2', { part: { params } })).parts[0].work[0].stretch.at
    expect(await begins({ tune: 11, fine: 100 })).toBe(await begins({ tune: 12 }))
  })

  it('is as loud in a short note as in a long one, and as soon, on a bow that takes its time', async () => {
    // Far longer than its short notes are, or hardly less long than one of them.
    for (const climb of [1, 0.4]) {
      const { notes, left } = await played(
        await soundOfStrings({ climb }),
        'C4:4 | r:4 | C4:0.5 r:3.5 | C4:0.25 r:3.75',
      )
      const [long, ...short] = notes
      const full = levelAt(left, long.atSec + 1.2, 0.5)
      for (const note of short) {
        const { atSec, durSec } = note
        const what = `${durSec} s, of a bow that takes ${climb} s`
        expect(Math.abs(lateness(left, note)), what).toBeLessThan(0.015)
        const own = levelAt(left, atSec + 0.05, durSec - 0.05)
        expect(own, what).toBeGreaterThan(full - 2)
        expect(own, what).toBeLessThan(full + 2)
      }
    }
    // For a low note it goes by slower, and takes as much longer.
    const audio = bowed(60, { climb: 0.25 })
    const sound = await soundOf([{ note: 60, audio, zone: { lowNote: 0, highNote: 127 } }])
    const isBegunLater = (note: number): boolean | undefined =>
      readyFor(sound, [{ note, seconds: 0.3 }]).handed[0].slurred
    expect([isBegunLater(48), isBegunLater(60)]).toEqual([true, undefined])
  })

  it('is all there as soon as its recording is, where that is soon after its bow', async () => {
    const { notes, left } = await played(
      await soundOfStrings({ before: 0.03, climb: 0.001 }),
      'r:1 C4:2 r:1',
    )
    const [{ atSec }] = notes
    // Where a sound speaks is told to within a hundredth of a second.
    expect(levelAt(left, atSec + 0.012, 0.005)).toBeGreaterThan(levelAt(left, atSec + 0.3, 0.2) - 2)
  })

  it('is not heard long before a low note, where one recording is for all keys', async () => {
    const all: Recorded = { note: 60, audio: bowed(60), zone: { lowNote: 0, highNote: 127 } }
    const { notes, left } = await played(await soundOf([all]), 'r:2 C2:1 r:1 | C6:1 r:3')
    expect(notes).toHaveLength(2)
    for (const each of notes) expect(Math.abs(lateness(left, each))).toBeLessThan(0.03)
    const [note] = notes
    // It goes by at a quarter of its speed, and so does the bow before it.
    expect(levelAt(left, note.atSec - 0.6, 0.4)).toBeLessThan(-100)
  })

  it('is heard when it is written as well where several of its recordings sound at once', async () => {
    /** One of those that sound for the same keys, each with a note of its own, so that they add up as players do. */
    const player = (note: number, how: Bowing, gainDb = 0): Recorded => ({
      ...{ note: 60, audio: bowed(note, how) },
      zone: { lowNote: 59, highNote: 62, gainDb },
    })
    const three = [0.2, 0.21, 0.22].map((before, i) =>
      player([60, 64, 67][i], { before, climb: 0.03 }),
    )
    const early = { before: 0.05, climb: 0.03 }
    for (const before of [
      [],
      // One who begins before the others is no beginning where he is not heard beside them, and is it where he is.
      [player(72, { ...early, db: -6 })],
      [player(72, early, -6)],
      [player(72, { ...early, db: 2 })],
    ]) {
      const sound = await soundOf([...three, ...before])
      const { left, notes } = await played(sound, 'r:1 C4:1 r:2 | C4:4')
      for (const note of notes) expect(Math.abs(lateness(left, note))).toBeLessThan(0.02)
    }
    // That is where those that speak have a quarter of the power of all.
    const [, second] = three
    const beginsBefore = async (...others: Recorded[]): Promise<number> =>
      readyFor(await soundOf([second, ...others]), [{ seconds: 2 }]).handed[0].early
    expect(await beginsBefore(player(72, { ...early, db: -7 }))).toBeGreaterThan(0.2)
    expect(await beginsBefore(player(72, { ...early, db: -3 }))).toBeLessThan(0.08)
    const two = [0.05, 0.12].map((before, i) => player(72 + i, { before, climb: 0.03, db: -5 }))
    expect(Math.abs((await beginsBefore(...two)) - 0.13)).toBeLessThan(0.02)
    // Short notes of slow players are as loud as long ones.
    const slow = [0.2, 0.21, 0.22].map((before) => player(60, { before, climb: 1 }))
    const { left, notes } = await played(await soundOf(slow), 'C4:4 | r:1 C4:0.5 r:2.5')
    const [long, short] = notes
    const full = levelAt(left, long.atSec + 1.2, 0.5)
    expect(Math.abs(levelAt(left, short.atSec + 0.1, 0.15) - full)).toBeLessThan(3)
  })

  it('plays the notes that are written where they follow each other in one recording', async () => {
    const keys = KEYS.slice(0, 3)
    const EACH = 2
    // The last of them is the loudest, so that is where the recording is at its full level.
    const all = new Float32Array(keys.length * EACH * RATE)
    keys.forEach((note, i) =>
      all.set(bowed(note, { db: 2 * i, seconds: EACH }).channels[0], i * EACH * RATE),
    )
    const sound = await soundOf(
      keys.map((note, i) => ({
        ...{ note, audio: { channels: [all], sampleRate: RATE } },
        zone: { startFrame: i * EACH * RATE, endFrame: (i + 1) * EACH * RATE },
      })),
    )
    const { notes, left } = await played(sound, 'C3:2 E3:2 | Ab3:4')
    for (const { atSec, note } of notes) {
      const heard = keys.map((key) => toneAt(left, key, atSec + 0.7, 0.4))
      expect(keys[heard.indexOf(Math.max(...heard))], `at ${atSec}`).toBe(note)
    }
  })

  it('begins its bow before a note for as long as the short ones of its notes leave time for', async () => {
    const sound = await soundOfStrings({ before: 0.6 })
    const early = (...seconds: number[]): number =>
      readyFor(
        sound,
        seconds.map((each) => ({ seconds: each })),
      ).handed[0].early
    // That is three tenths of a note, and a quarter of a second at most.
    expect(early(0.2)).toBeCloseTo(0.06, 2)
    expect(early(0.5)).toBeCloseTo(0.15, 2)
    expect(early(2)).toBeCloseTo(0.25, 2)
    // One short note among many long ones does not cut theirs.
    expect(early(2, 2, 2, 2, 0.2)).toBeCloseTo(0.25, 2)
    expect(early(2, 2, 2, 0.2, 0.2)).toBeCloseTo(0.06, 2)
  })

  it('hides where its bow was cut, and has all of it there long before its note', async () => {
    const { notes, left } = await played(await soundOfStrings({ before: 0.6 }), 'r:4 | C4:4')
    const [{ atSec }] = notes
    /** How loud it is against the bow alone, by how both were made. */
    const againstBow = (sec: number, seconds: number): number =>
      levelAt(left, atSec + sec, seconds) -
      (levelAt(left, atSec + 0.3, 1) + 20 * Math.log10(0.1 / Math.sqrt(12) / Math.SQRT1_2))
    expect(againstBow(-0.25, 0.005)).toBeLessThan(-18)
    // The sampler takes a dB off the top of a noise.
    expect(Math.abs(againstBow(-0.16, 0.06))).toBeLessThan(2)
  })

  it('begins each note as early as the layer that it plays takes to be heard', async () => {
    /** A soft layer that takes long, and a hard one that does not. Both go round from before they are heard. */
    const layers = [
      { before: 0.3, db: -12, zone: { highVelocity: 63 } },
      { before: 0.12, db: 0, zone: { lowVelocity: 64 } },
    ].map(({ zone, ...how }): Recorded => ({
      ...{ note: 60, audio: bowed(60, how) },
      zone: { ...zone, loop: { startFrame: 0.08 * RATE, endFrame: 2.9 * RATE } },
    }))
    const both = await soundOf(layers)
    for (const [i, gain] of [50 / 127, 100 / 127].entries()) {
      const { note, audio, zone } = layers[i]
      const alone = await soundOf([{ note, audio, zone: { loop: zone?.loop } }])
      for (const slurred of [false, true]) {
        const [own, its] = [both, alone].map(
          (sound) => readyFor(sound, [{ gain, slurred, seconds: 1 }]).handed[0].early,
        )
        expect(own, `${slurred ? 'slurred' : 'struck'} in layer ${i}`).toBe(its)
        expect(own).toBeGreaterThan(0.03)
      }
    }
  })

  it('comes in softly on a bow that was cut where it is loudest, and is there at once where it is struck', async () => {
    const cut = strings({ before: 0, climb: 0.0001 })
    const held = await played(await soundOf(cut), 'r:1 C4:2 r:1')
    const struck = await played(await soundOf(cut, 'piano'), 'r:1 C4:2 r:1')
    const first = ({ notes: [{ atSec }], left }: Played): number =>
      levelAt(left, atSec, 0.002) - levelAt(left, atSec + 0.3, 0.2)
    expect(first(held)).toBeLessThan(-10)
    expect(first(struck)).toBeGreaterThan(-4)
    for (const { left, notes } of [held, struck]) {
      expect(Math.abs(lateness(left, notes[0]))).toBeLessThan(0.01)
    }
  })

  it('is made ready anew where somebody says that it is of another family', async () => {
    const { shelf, instrument } = inLibrary(strings(), 'synth')
    const found = await shelfSound(shelf, instrument.id)
    if (!found || 'wrong' in found) throw new Error('there is no such instrument')
    const family = { value: 'choir', from: 'person', sure: 1 } as const
    const { plays } = readied(shelf, { ...instrument, family }, found.sound)
    const { plays: own } = await soundOf(strings(), 'choir')
    const paramsOf = (those: PartSound['plays']) =>
      those.kind === 'instrument' ? those.patch.instrument.params : undefined
    expect(paramsOf(found.sound.plays)).not.toEqual(paramsOf(own))
    expect(paramsOf(plays)).toEqual(paramsOf(own))
  })

  it('says whether its notes can grow and fall while they are held', async () => {
    const swells = async (family: SoundFamily) => {
      const { plays } = await soundOf(strings(), family)
      return plays.kind === 'instrument' ? plays.swells : 'no instrument'
    }
    expect([await swells('strings'), await swells('organ')]).toEqual(['struck', undefined])
  })

  it('is no other sound: a recording that is played as it is stays what it was', () => {
    const { shelf, instrument } = inLibrary(strings())
    const plays: PartSound['plays'] = {
      ...{ kind: 'recording', seconds: 1, note: 60 },
      takes: () => Promise.resolve([]),
    }
    const sound = { plays }
    expect(readied(shelf, instrument, sound)).toBe(sound)
  })

  it('is no kit: the drums of one are left as they were struck', async () => {
    const drums = [0, -9, 4].map((db, i): Recorded => ({
      ...{ note: 36 + i, audio: bowed(60, { db, before: 0, climb: 0.001, seconds: 0.5 }) },
    }))
    const { plays, ...kit } = await soundOf(drums, 'percussion')
    expect(Object.values(kit.drums ?? {})).toEqual([36, 37, 38])
    expect(plays).toMatchObject({ patch: { instrument: { params: { tone: 18000 } } } })
    expect('ready' in plays).toBe(false)
  })

  it('comes in as slowly as its part says', async () => {
    const sound = await soundOfStrings()
    const attack = async (part: JsonObject): Promise<number | undefined> => {
      const [{ work }] = (await partOf(sound, 'C4:4', { part })).parts
      return (await work[0].job()).patch.instrument?.params?.attack
    }
    expect(await attack({ params: { attack: 0.4 } })).toBe(0.4)
    // A bow of which something was cut off comes in, and is all there before its note is heard.
    const own = await attack({})
    expect(own).toBeGreaterThan(0.01)
    expect(own).toBeLessThan(0.23)
    // A short note does so too, on a bow that takes longer than that note is.
    const { notes, left } = await played(await soundOfStrings({ climb: 1 }), 'r:1 C4:0.5 r:2.5', {
      part: { params: { attack: 2 } },
    })
    const [{ atSec }] = notes
    expect(levelAt(left, atSec + 0.05, 0.03)).toBeLessThan(levelAt(left, atSec + 0.2, 0.03) - 4)
  })

  it('comes and goes as its own file says, unless its part says otherwise', async () => {
    const { shelf, instrument } = inLibrary(strings())
    const found = await shelfSound(shelf, instrument.id)
    if (!found || 'wrong' in found) throw new Error('there is no such instrument')
    const settings = async (envelope: LibraryInstrument['envelope'], part: JsonObject = {}) => {
      const plain = { id: found.sound.id, name: 'A bow', content: 'a bow', role: 'pad' as const }
      const { plays, range } = { ...found.sound }
      const sound = readied(shelf, { ...instrument, envelope }, { ...plain, range, plays })
      const [{ work }] = (await partOf(sound, 'C4:4', { part })).parts
      const { attack, release } = (await work[0].job()).patch.instrument?.params ?? {}
      return [attack, release]
    }
    const [attack, release] = await settings(undefined)
    expect(await settings({ attackSec: 0.8, releaseSec: 3 })).toEqual([0.8, 3])
    expect(await settings({ attackSec: 0.8, releaseSec: 3 }, { params: { attack: 0.2 } })).toEqual([
      ...[0.2, 3],
    ])
    // A sampler that says it comes in at once says nothing of a bow that was cut.
    expect(await settings({ attackSec: 0.001 })).toEqual([attack, release])
  })

  it('is at the pitch it was recorded at on every key where its pitch does not follow them', async () => {
    const zone = { lowNote: 36, highNote: 84, pitchTrack: 0 }
    const sound = await soundOf([{ note: 60, audio: bowed(60), zone }], 'voice')
    const { notes, left } = await played(sound, 'C3:2 C5:2')
    for (const { atSec } of notes) {
      const [own, other] = [60, 48].map((note) => toneAt(left, note, atSec + 0.6, 0.3))
      expect(own).toBeGreaterThan(other + 30)
    }
  })
})

describe('slurred notes of a recorded instrument', () => {
  const RISING = [60, 62, 64, 65, 67, 69]

  /** Recordings that go round from so early on that a note which starts there is still to speak. */
  const goingRound = (): Promise<PartSound> =>
    soundOfStrings({}, { startFrame: 0.08 * RATE, endFrame: 2.9 * RATE })

  it('go over into each other with no hole and no bump between them', async () => {
    const cut = await soundOfStrings({ before: 0, climb: 0.0001 })
    for (const sound of [await soundOfStrings(), await goingRound(), cut]) {
      const { notes, left } = await soundingOf(await workFor(sound, line(RISING, 0.8)))
      for (const { atSec, slurred } of notes) {
        if (!slurred) continue
        const beside = (levelAt(left, atSec - 0.4, 0.28) + levelAt(left, atSec + 0.15, 0.28)) / 2
        const over = Array.from({ length: 33 }, (_, i) =>
          levelAt(left, atSec - 0.12 + 0.0075 * i, 0.03),
        )
        expect(Math.min(...over), `at ${atSec}`).toBeGreaterThan(beside - 2.2)
        expect(Math.max(...over), `at ${atSec}`).toBeLessThan(beside + 1.5)
      }
    }
  })

  it('are heard when they are written, each at its own pitch', async () => {
    for (const sound of [await soundOfStrings(), await goingRound()]) {
      const { notes, left } = await soundingOf(await workFor(sound, line(RISING, 0.8)))
      for (const [i, { atSec, note }] of notes.entries()) {
        if (i === 0) continue
        /** How much there is of the note before and of this one, in 30 ms. */
        const shareAt = (sec: number): number =>
          toneAt(left, note, sec, 0.03) - toneAt(left, notes[i - 1].note, sec, 0.03)
        expect(shareAt(atSec - 0.06), `before ${atSec}`).toBeLessThan(0)
        expect(shareAt(atSec + 0.03), `after ${atSec}`).toBeGreaterThan(0)
      }
    }
  })

  it('are played where there is nothing else in a stretch', async () => {
    const sound = await soundOfStrings()
    const slurred = line(RISING, 0.8).map((each) => ({ ...each, slurred: true }))
    const { jobs, notes, left } = await soundingOf(await workFor(sound, slurred))
    expect(jobs).toHaveLength(1)
    expect(jobs[0].hands?.map(({ notes: own, settings }) => [own.length, !!settings])).toEqual([
      [6, true],
    ])
    expect(Math.abs(lateness(left, notes[0]))).toBeLessThan(0.02)
    expect(levelAt(left, 1, 4)).toBeGreaterThan(-40)
  })

  it('may be struck beside another that is not', async () => {
    const sound = await soundOfStrings()
    const { jobs, left } = await soundingOf(
      await workFor(sound, [
        { atSec: 0.5, note: 60, goesOn: true },
        { atSec: 1.5, note: 64, slurred: true },
        { atSec: 1.5, note: 67 },
      ]),
    )
    expect(jobs[0].hands?.map(({ notes }) => notes.map(({ note }) => note))).toEqual([
      [60, 67],
      [64],
    ])
    for (const note of [64, 67]) {
      expect(toneAt(left, note, 1.9, 0.4)).toBeGreaterThan(toneAt(left, 60, 0.9, 0.4) - 3)
    }
    // It comes in as it does where no other is slurred.
    const [beside, alone] = [[false, true], [false]].map(
      (those) =>
        readyFor(
          sound,
          those.map((slurred) => ({ slurred, seconds: 2 })),
        ).settings,
    )
    expect(beside).toEqual(alone)
  })

  it('end sooner than notes that are let go, unless the piece says how long they ring', async () => {
    const sound = await soundOfStrings()
    const { handed } = readyFor(
      sound,
      [true, true, false].map((goesOn) => ({ goesOn, seconds: 1 })),
    )
    expect(handed.map(({ sooner = 0 }) => sooner > 0)).toEqual([true, true, false])
    const releases = async (over?: JsonObject) => {
      const { work } = await workFor(sound, line([60, 62, 64], 1), { over })
      const { moves } = await work[0].job()
      return moves.flatMap(({ device, param, points }) =>
        device === 'instrument' && param === 'release' ? [points.map(({ value }) => value)] : [],
      )
    }
    const [own, ...more] = await releases()
    expect(more).toEqual([])
    // Down for each note that another goes on from, and back.
    const [usual, sooner] = [Math.max(...own), Math.min(...own)]
    expect(sooner).toBeLessThan(usual / 2)
    expect(own).toEqual([usual, sooner, sooner, usual, usual, sooner, sooner, usual])
    const [said, ...others] = await releases({ moves: { 'it.zone-sampler.release': [0.5, 2] } })
    expect(others).toEqual([])
    expect(said).toEqual([...said].sort((a, b) => a - b))
    expect(said.at(-1)).toBe(2)
    // Nothing else that moves says it, and one that rings for less than that already is left so.
    const others2 = { 'it.zone-sampler.tone': [2000, 9000], 'it.ambient-comp.release': [0.1, 0.4] }
    expect(await releases({ part: { effects: ['ambient-comp'] }, moves: others2 })).toEqual([own])
    expect(await releases({ part: { params: { release: 0.05 } } })).toEqual([])
  })

  it('end sooner at their own ends, whatever else is held then, and for no longer than that takes', async () => {
    const sound = await soundOfStrings()
    const { slurs: { release } = { release: 0 } } = readyFor(sound, [{ seconds: 1 }])
    const written: Written[] = [
      { atSec: 0, durSec: 3, note: 48, goesOn: true },
      { atSec: 0.5, durSec: 1, note: 60, goesOn: true },
      // Two voices that go on at nearly the same time, and one more that does just as those have died away.
      { atSec: 0.5, durSec: 1.004, note: 64, goesOn: true },
      { atSec: 0.5, durSec: 1.013 + release / 2, note: 67, goesOn: true },
      { atSec: 3, durSec: 1, note: 50, slurred: true },
    ]
    const { work } = await workFor(sound, written)
    const { hands = [], moves } = await work[0].job()
    const [{ notes: struck }] = hands
    const points = moves.find(({ param }) => param === 'release')?.points ?? []
    const times = points.map(({ timeSec }) => timeSec)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    const lane = new ParamLane({ breakpoints: points })
    const [usual, sooner] = [points[0].value, Math.min(...points.map(({ value }) => value))]
    expect(struck).toHaveLength(4)
    for (const { at, frames } of struck) {
      expect(lane.valueAt((at + frames) / RATE)).toBeCloseTo(sooner, 6)
    }
    const first = Math.min(...struck.map(({ at, frames }) => at + frames)) / RATE
    // What is let go a moment before or a while after that rings on as any other.
    for (const sec of [first - 0.02, first + 1.5 * sooner, 2.5]) {
      expect(lane.valueAt(sec), `at ${sec}`).toBe(usual)
    }
    expect(usual).toBeGreaterThan(2 * sooner)
  })

  it('are struck as any other where nothing keeps a note going', async () => {
    const { work } = await workFor(await soundOf(strings(), 'piano'), line(RISING, 0.5))
    const { hands = [] } = await work[0].job()
    expect(hands.map(({ notes, settings }) => [notes.map(({ note }) => note), settings])).toEqual([
      [RISING, undefined],
    ])
  })
})

describe('the work of a recorded instrument', () => {
  it('is the same for the same notes, and another where another of them is slurred', async () => {
    const sound = await soundOfStrings()
    const key = async (notes: readonly Written[]): Promise<string> =>
      (await workFor(sound, notes)).work[0].key
    const slurred = line([60, 62, 64], 1)
    const anew = slurred.map((each, i) => ({ ...each, slurred: i === 2, goesOn: i === 1 }))
    expect(await key(slurred)).toBe(await key(line([60, 62, 64], 1)))
    expect(await key(slurred)).not.toBe(await key(anew))
  })

  /** Three takes of each note, which do not take as long as each other to speak. */
  const takes = (): Recorded[] =>
    [60, 64].flatMap((note) =>
      [0.05, 0.2, 0.11].map((before, i) => ({
        ...{ note, audio: bowed(note + i / 1000, { before, climb: 0.02, seconds: 1 }) },
        zone: {
          ...{ lowNote: note - 2, highNote: note + 1 },
          turn: { group: note, position: i + 1, of: 3 },
        },
      })),
    )

  it('has every note once, as it is written: short, over one another and in any place', async () => {
    const random = seededRandom(7, 'notes of a test')
    let atSec = 0
    const notes = Array.from({ length: 300 }, (_, i): Written => {
      // A run, a trill on two keys, the same key over and over, and grace notes.
      atSec += [0, 0.01, 0.03, 0.12, 0.5][Math.floor(random() * 5)]
      return {
        ...{ atSec, durSec: [0.001, 0.02, 0.1, 0.6, 2][Math.floor(random() * 5)] },
        ...{ note: 58 + Math.floor(random() * 8), gain: 0.2 + i / 400 },
        ...{ slurred: random() < 0.3, goesOn: random() < 0.3 },
      }
    })
    // Takes in turn, and a bow that is there at once.
    const cut = await soundOfStrings({ before: 0, climb: 0.0001 })
    for (const [sound, inTurn] of [
      [await soundOf(takes()), true] as const,
      [cut, false] as const,
    ]) {
      const { work } = await workFor(sound, notes)
      const jobs = await Promise.all(work.map(({ job }) => job()))
      const played = jobs.flatMap(({ hands = [] }) => hands.map(({ notes: own }) => own))
      const given = played.flat()
      expect(given).toHaveLength(notes.length)
      expect(given.every(({ at, frames }) => at >= 0 && frames >= 1)).toBe(true)
      // How hard it is struck tells which of them it is.
      const gains = given.map(({ gain }) => gain).sort((a, b) => a - b)
      expect(new Set(gains).size).toBe(notes.length)
      for (const those of played) {
        // Which takes are read is told by the order they are given in, and which are played by when they are struck.
        const struck = those.map(({ at }) => at)
        expect(struck).toEqual([...struck].sort((a, b) => a - b))
        for (let key = 58; key < 66; key += 1) {
          const times = those.flatMap(({ note, gain }) =>
            note === key ? [notes[gains.indexOf(gain)].atSec] : [],
          )
          // The takes of a key go in turn by the order that its notes are struck in.
          if (inTurn) expect(times).toEqual([...times].sort((a, b) => a - b))
        }
      }
    }
  })

  it('begins with its first note, and what moves in it is where the piece has it', async () => {
    const sound = await soundOfStrings()
    const over = { moves: { 'it.zone-sampler.tone': [1000, 4000] } }
    for (const [play, atSec] of [
      ['C4:4 | r:4', 0],
      ['r:4 | C4:4', 2],
    ] as const) {
      const [{ work }] = (await partOf(sound, play, over)).parts
      expect(work).toHaveLength(1)
      const [{ stretch, frames, job }] = work
      const { hands = [], moves, tail, before = 0, ...made } = await job()
      const begins = stretch.at - before
      // A piece has nothing before its start. What is struck before that is rendered, and is not heard.
      expect([stretch.at, before > 0]).toEqual([atSec === 0 ? 0 : begins, atSec === 0])
      const [note] = hands[0].notes
      expect(begins).toBe(Math.round(atSec * RATE) - (note.frames - 2 * RATE))
      expect(note.at).toBe(0)
      // Its tail is counted from where its last note is let go.
      expect(before + made.frames).toBe(note.frames)
      expect(frames).toBe(note.frames + tail)
      const top = moves[0].points.find(({ value }) => value === 4000)
      expect(begins / RATE + (top?.timeSec ?? 0)).toBeCloseTo(4, 1)
    }
  })

  it('has no note that is over before a round of it begins', async () => {
    const sound = await soundOfStrings()
    const { parts, courses } = await partOf(sound, 'C4:4')
    const held = [{ atSec: 0, durSec: 4, note: 55, round: true, bpm: 120 }]
    // Its last ten milliseconds are over the end of the round, and it is let go 20 ms before its time.
    const notes = [
      { atSec: 3, durSec: 1.01, note: 60, gain: 0.7, beat: 0, written: true, goesOn: true },
    ]
    const [{ job }] = workOf({ part: parts[0].played.part, notes, held }, courses, {
      ...{ sampleRate: RATE, seed: 1, lapSec: 4 },
    })
    const given = (await job()).hands?.flatMap(({ notes: own }) => own) ?? []
    expect(given.filter(({ note }) => note === 60)).toHaveLength(4)
    expect(given.every(({ at, frames }) => at + frames > 0)).toBe(true)
  })
})
