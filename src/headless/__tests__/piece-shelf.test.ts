// A sound of a person's library as a part of a piece: what becomes of a hit, a
// held note, a loop and a place that was recorded, and how each is then heard.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { madeId, madeSound, type Making } from '../../library/__tests__/made-sounds'
import { soundId } from '../../library/entry'
import { hearSound } from '../../library/hear'
import { type LibrarySound } from '../../library/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound, type RecordedSound } from '../piece/format'
import { prepare } from '../piece/prepare'
import { FAMILY_ROLES, roleNamed } from '../piece/roles'
import { type Shelf, shelfSound } from '../piece/shelf'
import { renderStretch } from '../piece/stretch-job'
import { RATE } from './context-support'
import { hiss, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

// A minute of a piece takes its time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- A library in memory ------------------------------------------------------------

/** A sound a person has, with its samples. */
interface Kept {
  readonly entry: LibrarySound
  readonly audio: PlanarAudio
}

/** A sound by where it lies and by its samples, with what its file says and what was heard in it. */
function kept(path: string, audio: PlanarAudio, { heard, ...making }: Making = {}): Kept {
  const { channels, sampleRate } = audio
  const entry = madeSound(path, {
    ...making,
    seconds: channels[0].length / sampleRate,
    heard: { channels: channels.length, sampleRate, ...heard },
  })
  return { entry: { ...entry, id: soundId(channels, sampleRate) }, audio }
}

/** One that no test listens to. */
const unheard = (path: string, seconds: number, making: Making = {}): Kept =>
  kept(path, { channels: [new Float32Array(seconds * 1000)], sampleRate: 1000 }, making)

const shelfOf = ({ entry, audio }: Kept, over: Partial<Shelf> = {}): Shelf => ({
  get: (id) => (id === entry.id ? entry : undefined),
  missing: () => Promise.resolve(null),
  audio: () => Promise.resolve(audio),
  credit: () => undefined,
  ...over,
})

/** What a sound is to a part. */
async function soundOf(sound: Kept, over: Partial<Shelf> = {}): Promise<PartSound> {
  const found = await shelfSound(shelfOf(sound, over), sound.entry.id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such sound')
  return found.sound
}

async function recordingOf(sound: Kept): Promise<RecordedSound> {
  const { plays } = await soundOf(sound)
  if (plays.kind !== 'recording') throw new Error(`"${sound.entry.name}" is played by a device`)
  return plays
}

/** What is said of a piece of one part, which plays this sound. */
async function read(shelf: Shelf, id: string, play: JsonValue, over: JsonObject = {}) {
  const { bars = 1, ...whole } = over
  return checkPiece(
    {
      ...{ title: 'A test', tempo: 120, ...whole },
      parts: { it: { sound: id, feel: STRICT } },
      sections: { A: { bars, play: { it: play } } },
    },
    {
      finder: {
        find: async (asked) => (await shelfSound(shelf, asked)) ?? { wrong: `has no ${asked}` },
      },
    },
  )
}

/** One side of what a part plays with this sound, and what is said of it. */
async function played(sound: Kept, play: JsonValue, over: JsonObject = {}) {
  const { piece, issues } = await read(shelfOf(sound), sound.entry.id, play, over)
  const said = issues.map(issueLine)
  if (!piece) throw new Error(said.join('\n'))
  const [{ work }] = prepare(piece, RATE).parts
  const { audio } = await renderStretch(await work[0].job(), { sliceMs: 0 })
  return { left: audio.channels[0], said }
}

// --- Measures -----------------------------------------------------------------------

const between = (x: Float32Array, fromSec: number, toSec: number): Float32Array =>
  x.subarray(Math.round(fromSec * RATE), Math.round(toSec * RATE))

/** How unlike a recording what is heard is, at whatever level: 0 for the same, sample for sample. */
function unlike(heard: Float32Array, recorded: Float32Array): number {
  let both = 0
  let own = 0
  heard.forEach((x, i) => {
    both += x * recorded[i]
    own += recorded[i] ** 2
  })
  return heard.reduce((most, x, i) => Math.max(most, Math.abs((x * own) / both - recorded[i])), 0)
}

const level = (x: Float32Array): number =>
  Math.sqrt(x.reduce((sum, value) => sum + value * value, 0) / x.length)

/** How much there is of a frequency. */
function toneLevel(x: Float32Array, hz: number): number {
  let re = 0
  let im = 0
  x.forEach((value, i) => {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)
    const phase = (2 * Math.PI * hz * i) / RATE
    re += window * value * Math.cos(phase)
    im -= window * value * Math.sin(phase)
  })
  return Math.hypot(re, im)
}

/** How far the strongest tone near a note is from it, in cents. */
function centsFrom(note: number, x: Float32Array): number {
  let best = 0
  for (const step of [10, 1, 0.1]) {
    const around = Array.from({ length: 21 }, (_, i) => best + (i - 10) * step)
    const levels = around.map((cents) => toneLevel(x, noteFrequency(note + cents / 100)))
    best = around[levels.indexOf(Math.max(...levels))]
  }
  return best
}

const midi = (hz: number): number => 69 + 12 * Math.log2(hz / 440)

// --- What is hit --------------------------------------------------------------------

describe('a sound of the library that is played once', () => {
  it('is as it was recorded where it has no note, whatever steps or notes ask for it', async () => {
    const rattle = hiss(0.5)
    const snare = kept(
      'Drums/Snare Tight.wav',
      take(0.4, (sec) => rattle() * Math.exp(-sec * 12)),
    )
    const [recorded] = snare.audio.channels
    for (const play of ['x...x...x...x...', 'C3 C4 F#5 A0']) {
      const { left } = await played(snare, play)
      for (const beat of [0, 1, 2, 3]) {
        const heard = between(left, beat / 2, beat / 2 + 0.39)
        expect(unlike(heard, recorded), `${play} at ${beat}`).toBeLessThan(1e-6)
      }
    }
    const { range, ...sound } = await soundOf(snare)
    expect(sound).toMatchObject({ role: 'snare', plays: { kind: 'recording', note: null } })
    expect(range).toBeUndefined()
  })

  it('is at its own note as it was recorded, and as far from there as another note is', async () => {
    const bass = kept('Bass/Sub Bass E1.wav', take(1.5, tone(noteFrequency(28), 0.5)), {
      heard: { pitch: { value: 28, sure: 0.9 } },
    })
    const { left } = await played(bass, 'E1:2 A1:2')
    expect(unlike(between(left, 0, 1), bass.audio.channels[0])).toBeLessThan(1e-6)
    expect(Math.abs(centsFrom(33, between(left, 1, 2)))).toBeLessThan(2)
    // Two octaves to each side.
    expect(await soundOf(bass)).toMatchObject({ role: 'bass', range: [4, 52] })
  })

  it('is played no lower than the lowest note there is, and no higher than the highest', async () => {
    const range = async (value: number) =>
      (await soundOf(unheard('Bass/Hit.wav', 1, { heard: { pitch: { value, sure: 0.9 } } }))).range
    expect(await range(16)).toEqual([0, 40])
    expect(await range(112)).toEqual([88, 127])
  })

  it('is in tune where the recording is not', async () => {
    const audio = take(1.5, tone(noteFrequency(40.3), 0.5))
    const heard = hearSound(audio.channels, RATE)
    const sharp = kept('Bass/Bass Pluck E2.wav', audio, { heard })
    expect(sharp.entry.note?.value).toBe(40)
    const { left } = await played(sharp, 'E2:2')
    expect(Math.abs(centsFrom(40, between(left, 0, 1)))).toBeLessThan(2)
  })

  it('is at the note it is said to be where what was heard is another, or is a guess', async () => {
    const at = async (pitch: { value: number; sure: number }, note?: number) =>
      recordingOf(
        unheard('Bass/Bass Pluck E2.wav', 1, {
          heard: { pitch },
          corrections: note === undefined ? [] : [{ by: 'person', note }],
        }),
      )
    // Told to be a note that nothing in the sound bears out.
    expect((await at({ value: 45.2, sure: 0.9 }, 40)).note).toBe(40)
    expect((await at({ value: 40.4, sure: 0.2 })).note).toBe(40)
    // The octave is theirs, and how far it is out of tune is heard all the same.
    expect((await at({ value: 52.2, sure: 0.9 }, 40)).note).toBeCloseTo(40.2, 6)
  })

  it('is at the first note of its key where it has several', async () => {
    const chord = kept(
      'Keys/E-Piano Chord Dm.wav',
      take(1.5, (sec) =>
        [62, 65, 69].reduce((sum, note) => sum + tone(noteFrequency(note), 0.2)(sec), 0),
      ),
    )
    expect(chord.entry.key?.value).toEqual({ root: 2, mode: 'minor' })
    const { left } = await played(chord, 'D4:2 E4:2')
    expect(unlike(between(left, 0, 1), chord.audio.channels[0])).toBeLessThan(1e-6)
    expect(Math.abs(centsFrom(64, between(left, 1, 2)))).toBeLessThan(2)
    expect((await soundOf(chord)).range).toEqual([38, 86])
  })

  it('is at the root of its key too where nobody knows whether that is major or minor', async () => {
    const chord = unheard('Keys/E-Piano Chord D.wav', 1)
    expect(chord.entry).toMatchObject({ key: null, keyRoot: { value: 2 } })
    expect((await recordingOf(chord)).note).toBe(62)
  })

  it('has no note where it is a drum that is named for a key', async () => {
    const snare = unheard('Drums/Snare Tight Am.wav', 0.3)
    expect(snare.entry.key?.value).toEqual({ root: 9, mode: 'minor' })
    expect((await recordingOf(snare)).note).toBeNull()
  })

  it('counts from the first note of its key that is nearest to middle C', async () => {
    const notes = await Promise.all(
      ['Cmaj', 'Fmaj', 'Gmaj', 'Abmaj', 'Bm'].map(async (key) => {
        const { note } = await recordingOf(unheard(`Keys/E-Piano Chord ${key}.wav`, 1))
        return note
      }),
    )
    // C4, F4, G3, Ab3 and B3.
    expect(notes).toEqual([60, 65, 55, 56, 59])
  })
})

// --- What is held -------------------------------------------------------------------

describe('a held note with the points it goes round between', () => {
  const facts = { loop: { startFrame: RATE, endFrame: 2.5 * RATE } }
  /** Three seconds at 150 Hz, which go round in whole waves from the first second on. */
  const pad = kept(
    'Pads/Warm Pad D3.wav',
    take(3, (sec) => Math.min(1, sec / 0.3) * tone(150, 0.4)(sec)),
    { facts, heard: { pitch: { value: midi(150), sure: 0.9 } } },
  )

  it('lasts for as long as a part holds it, and is in tune', async () => {
    const { left, said } = await played(pad, { hold: 'D3' }, { bars: 10 })
    expect(said).toEqual([])
    const there = level(between(left, 1, 2))
    expect(there).toBeGreaterThan(0.01)
    for (let sec = 2; sec < 20; sec += 1) {
      expect(level(between(left, sec, sec + 1)) / there).toBeCloseTo(1, 2)
    }
    // It is let go after that.
    expect(level(between(left, 20.5, 20.6)) / there).toBeLessThan(0.01)
    expect(Math.abs(centsFrom(50, between(left, 9, 11)))).toBeLessThan(2)
  })

  it('is played two octaves to each side of its note', async () => {
    expect(await soundOf(pad)).toMatchObject({
      role: 'pad',
      range: [26, 74],
      plays: {
        kind: 'instrument',
        patch: { instrument: { deviceId: 'zone-sampler', params: { tone: 18000 } } },
      },
    })
  })

  it('is what it is held for also where it is said to go round, and a loop is none', async () => {
    const named = (path: string, making: Making = {}) =>
      soundOf(kept(path, pad.audio, { facts, ...making }))
    const hits = { heard: { onsetsSec: [0, 1, 2] } }
    expect((await named('Pads/Warm Pad Loop D3.wav')).plays.kind).toBe('instrument')
    // Programs write the two ends of a loop into the same place of the file.
    expect((await named('Loops/Pad Loop 80bpm Dm.wav')).plays.kind).toBe('recording')
    expect((await named('Loops/Keys Loop Dm.wav', hits)).plays.kind).toBe('recording')
    expect((await named('Drums/Tom D3.wav')).plays.kind).toBe('recording')
    // And wind goes on as a whole, whatever note it is named for.
    const wind = await recordingOf(unheard('Field/Wind D3.wav', 9, { facts }))
    expect(wind).toMatchObject({ note: 50, loop: 'bed' })
  })

  it('is known by its note as well, which is no part of its samples', async () => {
    const entry = { ...pad.entry, note: { value: 51, from: 'person', sure: 1 } as const }
    const before = await soundOf(pad)
    const after = await soundOf({ ...pad, entry })
    expect(before.content).toBeDefined()
    expect(after.content).not.toBe(before.content)
  })
})

// --- What goes round ----------------------------------------------------------------

describe('a loop of the library', () => {
  const struck = (sec: number): number =>
    sec < 0 ? 0 : 0.8 * Math.exp(-sec * 40) * Math.cos(2 * Math.PI * 180 * sec)

  it('of drums plays at the tempo of the piece, at its hits, and nothing is said of its key', async () => {
    const onsetsSec = [0, 0.5, 1, 1.5]
    const drums = kept(
      'Loops/Drum Loop 120bpm.wav',
      take(2, (sec) => onsetsSec.reduce((sum, at) => sum + struck(sec - at), 0)),
      { heard: { onsetsSec } },
    )
    const { left, said } = await played(
      drums,
      { hold: true },
      { tempo: 110, key: 'C minor', bars: 2 },
    )
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(/"Drum Loop 120bpm" is a loop.*cut at its hits to play at 110/)
    expect(said[0]).not.toMatch(/key|pitch/)
    const hits: number[] = []
    between(left, 0, (8 * 60) / 110 - 0.01).forEach((x, i) => {
      if (Math.abs(x) > 0.1 && i / RATE - (hits.at(-1) ?? -1) > 0.2) hits.push(i / RATE)
    })
    expect(hits).toHaveLength(8)
    hits.forEach((at, beat) => expect(Math.abs(at - (beat * 60) / 110)).toBeLessThan(0.002))
    const { loop, onsetsSec: where } = await recordingOf(drums)
    expect(loop).toEqual({ seconds: 2, tempo: 120, beats: 4, key: null, hits: true })
    expect(where).toEqual(onsetsSec)
  })

  it('in another key is moved to that of the piece, which is said', async () => {
    const riff = kept('Loops/Keys Riff 120bpm Am.wav', take(2, tone(220, 0.4)))
    const { left, said } = await played(riff, { hold: true }, { key: 'C minor' })
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('moved up 3 semitones, from A minor to C minor')
    expect(Math.abs(centsFrom(60, between(left, 0.2, 1.8)))).toBeLessThan(5)
  })

  it('that is known by the root of its key alone is taken in the mode of the piece, which is said', async () => {
    const riff = kept('Loops/Keys Riff 120bpm A.wav', take(2, tone(220, 0.4)))
    expect(riff.entry).toMatchObject({ key: null, keyRoot: { value: 9 } })
    const { left, said } = await played(riff, { hold: true }, { key: 'C minor' })
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('moved up 3 semitones, from A minor to C minor')
    expect(said[0]).toMatch(
      /; it is in A, major or minor not heard, and is taken in the mode of the piece\. label_sound with "key": "A major" or "A minor" settles it/,
    )
    expect(Math.abs(centsFrom(60, between(left, 0.2, 1.8)))).toBeLessThan(5)
    // Where nothing has to be done to it the mode is taken for granted all the same.
    for (const key of ['A major', 'A dorian', 'A phrygian']) {
      const there = await played(riff, { hold: true }, { key })
      expect(there.said).toHaveLength(1)
      expect(there.said[0]).toContain('is played as it is; it is in A, major or minor not heard')
    }
    expect((await played(riff, { hold: true }, {})).said).toEqual([])
  })

  it('in a key that is not known is left at its pitch, which is said', async () => {
    const riff = kept('Loops/Keys Riff 120bpm.wav', take(2, tone(220, 0.4)))
    const { left, said } = await played(riff, { hold: true }, { tempo: 110, key: 'C minor' })
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('its key is not known for sure, so its pitch is left')
    expect(Math.abs(centsFrom(57, between(left, 0.2, 1.8)))).toBeLessThan(5)
  })
})

describe('a recording of a place', () => {
  it('lasts through a section that is twice as long', async () => {
    const rain = kept('Field/Rain on a Roof.wav', take(30, hiss(0.3)))
    const { left } = await played(rain, { hold: true }, { bars: 30 })
    const there = level(between(left, 5, 10))
    expect(there).toBeGreaterThan(0.1)
    for (let sec = 1; sec < 60; sec += 1) {
      expect(Math.abs(level(between(left, sec, sec + 1)) / there - 1)).toBeLessThan(0.1)
    }
  })
})

describe('what goes round', () => {
  const told = (by: 'person' | 'model', loop: boolean): Making => ({ corrections: [{ by, loop }] })
  const struck = (count: number): Making => ({
    heard: { onsetsSec: Array.from({ length: count }, (_, i) => (3 * i) / count) },
  })

  it.each<[what: string, path: string, seconds: number, making: Making, loop: unknown]>([
    ['a place of four seconds', 'Field/Forest.wav', 4, {}, 'bed'],
    ['a shorter one', 'Field/Forest.wav', 3.9, {}, undefined],
    ['noise', 'Noise/Hiss.wav', 5, {}, 'bed'],
    ['a texture', 'Textures/Crackle.wav', 5, {}, 'bed'],
    ['a place a person calls no loop', 'Field/Forest.wav', 9, told('person', false), undefined],
    ['one a model calls no loop', 'Field/Forest.wav', 9, told('model', false), undefined],
    ['an effect that goes round', 'FX/Siren Loop.wav', 3, struck(3), 'bed'],
    ['a loop of one long sound', 'Loops/Pad Loop.wav', 3, {}, 'bed'],
    ['one that is struck on and on', 'Loops/Keys Loop.wav', 3, struck(4), { hits: true }],
    ['one that rings on after a few', 'Loops/Keys Loop.wav', 3, struck(3), { hits: false }],
    ['one that is bowed', 'Loops/Cello Loop.wav', 3, struck(7), { hits: false }],
    ['short strokes of a bow', 'Loops/Cello Loop.wav', 3, struck(8), { hits: true }],
    ['one that is sung', 'Loops/Vocal Loop.wav', 3, struck(7), { hits: false }],
    ['drums, however few', 'Loops/Drum Loop.wav', 3, struck(2), { hits: true, key: null }],
    ['what is hit once', 'Keys/Piano C4.wav', 9, {}, undefined],
  ])('is right for %s', async (_, path, seconds, making, loop) => {
    const { loop: found } = await recordingOf(unheard(path, seconds, making))
    expect(found).toEqual(typeof loop === 'object' ? { seconds, ...loop } : loop)
  })

  it('keeps the beat of a texture that is named for its tempo, and not one that was only heard', async () => {
    const named = unheard('Textures/Crackle Loop 120bpm.wav', 4)
    expect((await recordingOf(named)).loop).toMatchObject({ tempo: 120, beats: 8 })
    const heard = unheard('Textures/Crackle Loop.wav', 4, {
      heard: { tempo: { value: { bpm: 120, beats: 8 }, sure: 0.8 } },
    })
    expect(heard.entry.tempo?.value).toBe(120)
    expect((await recordingOf(heard)).loop).toBe('bed')
  })
})

// --- What is the same for all -------------------------------------------------------

describe('an entry of the library', () => {
  const snare = unheard('Drums/Snare Tight.wav', 0.3)

  it('is refused in words where it is missing, with those like it and how they are called', async () => {
    const like = [1, 2].map((number) => madeSound(`Drums/Snare 0${number}.wav`, { number }))
    const missing = {
      said: '"Snare Tight" cannot be played: its file is not there any more.',
      near: [madeId(1), madeId(2)],
    }
    const shelf = shelfOf(snare, {
      get: (id) => [snare.entry, ...like].find((entry) => entry.id === id),
      missing: () => Promise.resolve(missing),
    })
    const { piece, issues } = await read(shelf, snare.entry.id, 'x...')
    expect(piece).toBeNull()
    expect(issues.map(issueLine)).toEqual([
      `parts.it.sound: ${missing.said} Nearest: ${madeId(1)} ("Snare 01"), ${madeId(2)} ("Snare 02").`,
    ])
  })

  it('is none for an id the library has not', async () => {
    expect(await shelfSound(shelfOf(snare), 'lib:aaaaaaaaaaaa')).toBeUndefined()
  })

  it('has its id, its name and what its licence asks for', async () => {
    const credit = (id: string) => (id === snare.entry.id ? 'Recorded by somebody' : undefined)
    expect(await soundOf(snare, { credit })).toMatchObject({
      id: snare.entry.id,
      name: 'Snare Tight',
      content: snare.entry.id,
      credit: 'Recorded by somebody',
    })
  })
})

describe('the role of a family', () => {
  it('is the one its own word has, where that is a word for one', () => {
    const families = Object.keys(FAMILY_ROLES) as (keyof typeof FAMILY_ROLES)[]
    const known = families.flatMap((family) => {
      const named = roleNamed(family) ?? roleNamed(`${family}s`)
      return named ? [[family, named] as const] : []
    })
    expect(known.length).toBeGreaterThan(20)
    for (const [family, role] of known) expect(FAMILY_ROLES[family], family).toBe(role)
  })

  it('is what is nearest to it for the others', () => {
    expect(FAMILY_ROLES).toMatchObject({ rim: 'snare', brass: 'lead', winds: 'lead' })
  })
})
