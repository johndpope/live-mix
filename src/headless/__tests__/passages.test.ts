// The passages that sounds are heard through: that there is one for everything
// a sound can be heard as, that nothing in it changes from one sound to the
// next but the sound, and that every sound is given what it can play.

import { describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { type Candidate, type FitTo, inPlainWords, passageFor } from '../listening/passages'
import { pitchName } from '../music'
import { type Role, ROLES } from '../piece'
import { checkPiece } from '../piece/check'
import { type PartSound, type Piece, type Section } from '../piece/format'
import { renderPiece } from '../piece/render'
import { groupOf, placeOf } from '../piece/roles'
import { bankSound } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { click, finderOf, hiss, recording, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
readAssetsFromSource()

// --- Sounds -------------------------------------------------------------------------------------

const ofBank = (id: string, range?: readonly [number, number]): Candidate => {
  const sound = bankSound(id)
  if (!sound) throw new Error(`there is no ${id}`)
  return { sound, range }
}

/** Something that the package has for each role: an instrument, or a sound that is struck once. */
const TYPICAL: Readonly<Record<Role, Candidate>> = {
  lead: ofBank('flute'),
  voice: ofBank('choir'),
  bass: ofBank('string-bass'),
  drums: ofBank('drum-kit'),
  kick: { sound: recording('a-kick', { seconds: 0.4 }, { role: 'kick' }) },
  snare: { sound: recording('a-snare', { seconds: 0.2 }, { role: 'snare' }) },
  hats: { sound: recording('a-hat', { seconds: 0.05 }, { role: 'hats' }) },
  percussion: ofBank('night-drum'),
  chords: ofBank('felt-piano'),
  pluck: ofBank('harp'),
  bell: ofBank('modal-bells'),
  pad: ofBank('aurora'),
  drone: ofBank('drone'),
  effect: { sound: recording('a-door', { seconds: 0.8 }) },
  texture: ofBank('outdoors'),
}

/** The roles that a tune is written for, in which one note goes on to the next. */
const TUNEFUL = ['lead', 'voice', 'bass', 'chords', 'pluck', 'bell', 'pad'] as const
/** The drums that are heard one at a time. */
const ONE_DRUM = ['kick', 'snare', 'hats', 'percussion'] as const

/** An instrument of a person's own that has these keys and no others. */
const sampled = (low: number, high: number): Candidate => ({
  sound: { ...ofBank('organ').sound, id: 'lib:sampled', name: 'Sampled', range: [low, high] },
})

/** A loop of `beats` at `bpm`, struck on each of them. */
function loopOf(bpm: number, beats: number, more: { key?: null; tail?: number } = {}): Candidate {
  const { tail = 0, key } = more
  const seconds = (beats * 60) / bpm + tail
  const strike = click(0.5)
  const audio = take(seconds, (sec) => strike(sec % (60 / bpm)) + tone(220, 0.05)(sec))
  return {
    sound: recording(
      `lib:loop-${bpm}`,
      {
        seconds,
        loop: { seconds, tempo: bpm, beats, hits: true, ...(key === null && { key }) },
        onsetsSec: Array.from({ length: beats }, (_, beat) => (beat * 60) / bpm),
        takes: () => Promise.resolve([audio]),
      },
      { role: 'drums' },
    ),
  }
}

// --- Passages -----------------------------------------------------------------------------------

interface Read {
  readonly document: JsonObject
  readonly said: readonly string[]
  readonly piece: Piece
  /** What a piece has to say of it. */
  readonly issues: readonly string[]
  readonly seconds: number
}

/** The passage of a sound as a piece reads it. */
async function read(candidate: Candidate, as: Role, fit?: FitTo): Promise<Read> {
  const passage = passageFor(candidate, as, fit)
  if ('wrong' in passage) throw new Error(passage.wrong)
  const { document, said } = passage
  const { piece, issues } = await checkPiece(document, { finder: finderOf(candidate.sound) })
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const { seconds } = new Timeline(piece.form, piece.loop)
  return { document, said, piece, issues: issues.map(issueLine), seconds }
}

const wrongOf = (candidate: Candidate, as: Role, fit?: FitTo): string => {
  const passage = passageFor(candidate, as, fit)
  return 'wrong' in passage ? passage.wrong : 'nothing is wrong'
}

const IT = 'it'

interface Struck {
  /** Beats from the start of the section. */
  readonly beat: number
  readonly beats: number
  readonly note: number
  readonly velocity: number
}

/** What the sound that is tried plays in a section, in the order it is struck. */
const strikesIn = ({ lines }: Section): Struck[] =>
  (lines.get(IT) ?? [])
    .flatMap((line) => (line.kind === 'notes' ? line.notes : []))
    .sort((a, b) => a.beat - b.beat || a.note - b.note)

/** The same for one bar of it, from 0. */
const inBar = (section: Section, bar: number): Struck[] =>
  strikesIn(section).filter(({ beat }) => Math.floor(beat / section.beatsPerBar) === bar)

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/** The parts that play something in a section, beside the sound that is tried. */
const underIn = ({ lines }: Section): string[] =>
  [...lines].filter(([name, its]) => name !== IT && its.length > 0).map(([name]) => name)

const partsOf = (document: JsonObject): Readonly<Record<string, JsonValue>> =>
  document.parts as JsonObject

/** A passage made into sound at a loudness at which no limiter is needed. */
const rendered = ({ piece }: Read) =>
  renderPiece({ ...piece, mix: { ...piece.mix, loudness: -50 } }, { sliceMs: 0 })

/** The furthest that two sounds are apart, sample for sample, once the second is turned up by `gain`. */
function apart(
  one: PlanarAudio,
  other: PlanarAudio,
  { gain = 1, from = 0, to = Infinity }: { gain?: number; from?: number; to?: number } = {},
): number {
  let most = 0
  one.channels.forEach((channel, side) => {
    // What is in one channel is heard on both sides.
    const its = other.channels[side] ?? other.channels[0]
    const last = Math.min(to * one.sampleRate, Math.max(channel.length, its.length))
    for (let i = Math.round(from * one.sampleRate); i < last; i += 1) {
      most = Math.max(most, Math.abs((channel[i] ?? NaN) - (its[i] ?? NaN) * gain) || 0)
    }
  })
  return most
}

/** What is heard from one second of it to another. */
const between = ({ channels, sampleRate }: PlanarAudio, from: number, to: number): PlanarAudio => ({
  channels: channels.map((channel) => channel.subarray(from * sampleRate, to * sampleRate)),
  sampleRate,
})

const loudestOf = ({ channels }: PlanarAudio): number =>
  Math.max(
    ...channels.map((channel) => channel.reduce((most, x) => Math.max(most, Math.abs(x)), 0)),
  )

// --- What holds for every one ------------------------------------------------------------------

describe('the passage of a role', () => {
  it.each(ROLES)('%s is about eight seconds that a piece takes as they stand', async (role) => {
    const { seconds, issues } = await read(TYPICAL[role], role)
    expect(issues).toEqual([])
    expect(seconds).toBeGreaterThan(5)
    expect(seconds).toBeLessThan(11.5)
  })

  it.each(ROLES)('%s is heard alone first, and then with other parts under it', async (role) => {
    const { piece } = await read(TYPICAL[role], role)
    const [alone, together, ...more] = piece.form
    expect(more).toEqual([])
    expect(alone.lines.has(IT)).toBe(true)
    expect(underIn(alone)).toEqual([])
    expect(together.lines.has(IT)).toBe(true)
    expect(underIn(together).length).toBeGreaterThanOrEqual(2)
  })

  it.each(ROLES)('%s has a place of its own, and room beside what is under it', async (role) => {
    const { piece } = await read(TYPICAL[role], role)
    const its = piece.parts.find(({ name }) => name === IT)
    expect(its).toMatchObject({ role, level: 0 })
    for (const { name, role: other, level } of piece.parts) {
      if (name === IT) continue
      expect(groupOf(other), name).not.toBe(groupOf(role))
      expect(placeOf(other) + level, name).toBeLessThanOrEqual(placeOf(role) - 6)
    }
  })

  it.each(TUNEFUL)('%s begins soft and low, and ends quick, loud and high', async (role) => {
    const [alone] = (await read(TYPICAL[role], role)).piece.form
    const [soft, plain, quick] = [0, 1, 2].map((bar) => inBar(alone, bar))
    const levels = [soft, plain, quick].map((bar) => mean(bar.map(({ velocity }) => velocity)))
    expect(levels[0]).toBeLessThan(0.45)
    expect(levels[1]).toBeGreaterThan(0.6)
    expect(levels[1]).toBeLessThan(0.75)
    expect(levels[2]).toBeGreaterThan(0.8)
    const heights = [soft, quick].map((bar) => mean(bar.map(({ note }) => note)))
    expect(heights[1] - heights[0]).toBeGreaterThan(3)
    // How long a note lasts from the first to the last of them.
    const [slow, fast] = [soft, quick].map((bar) => Math.min(...bar.map(({ beats }) => beats)))
    expect(fast).toBeLessThan(slow)
  })

  it('is given to a drone in notes that go on, each higher than the one before', async () => {
    const [alone] = (await read(TYPICAL.drone, 'drone')).piece.form
    const notes = strikesIn(alone)
    const [first] = notes
    expect(first.velocity).toBeLessThan(0.45)
    expect(first.beats).toBeGreaterThan(2 * alone.beatsPerBar)
    expect(notes.every(({ beats }) => beats >= 3)).toBe(true)
    expect([...notes].sort((a, b) => a.note - b.note)).toEqual(notes)
    expect(Math.max(...notes.map(({ velocity }) => velocity))).toBeGreaterThan(0.8)
  })

  it.each([...TUNEFUL, 'drone'] as const)('%s never has one note twice at once', async (role) => {
    // What has an octave and no more is given every note in it, and none of them may fall together.
    const { piece } = await read(sampled(60, 71), role)
    for (const section of piece.form) {
      const notes = strikesIn(section)
      for (const [index, { beat, note }] of notes.entries()) {
        const sounding = notes
          .slice(0, index)
          .filter((each) => each.beat + each.beats > beat + 0.01)
        expect(sounding.map((each) => each.note)).not.toContain(note)
      }
    }
  })

  it('changes in nothing but the sound that is tried', async () => {
    const two = [ofBank('felt-piano'), { ...ofBank('organ'), preset: 'Harmonium' }]
    const [one, other] = await Promise.all(two.map((candidate) => read(candidate, 'chords')))
    expect(partsOf(one.document)[IT]).toMatchObject({ sound: 'felt-piano' })
    expect(partsOf(other.document)[IT]).toMatchObject({ sound: 'organ', preset: 'Harmonium' })
    const without = ({ document }: Read): JsonObject => ({
      ...document,
      parts: { ...partsOf(document), [IT]: null },
    })
    expect(without(other)).toEqual(without(one))
  })
})

describe('what is under the sound that is tried', () => {
  // Both are over in a moment, so that nothing is left of them where they rest.
  const short = (id: string, at: (sec: number) => number): Candidate => ({
    sound: recording(id, { seconds: 0.03, takes: () => Promise.resolve([take(0.03, at)]) }),
  })
  const two = [short('lib:one', hiss(0.4)), short('lib:two', tone(900, 0.2))]
  const both = async () => {
    const [one, other] = await Promise.all(two.map((candidate) => read(candidate, 'effect')))
    return { passage: one, first: await rendered(one), second: await rendered(other) }
  }
  type Made = Awaited<ReturnType<typeof rendered>>
  const under = ({ parts }: Made) => parts.filter(({ part }) => part.name !== IT)

  it('is the same to the sample for each of them', async () => {
    const { passage, first, second } = await both()
    expect(under(first).map(({ part }) => part.name)).toEqual(underIn(passage.piece.form[1]))
    for (const [index, its] of under(first).entries()) {
      const same = under(second)[index]
      expect(same.part).toEqual(its.part)
      expect(same.sounds.map(({ at }) => at)).toEqual(its.sounds.map(({ at }) => at))
      for (const [n, { made }] of its.sounds.entries()) {
        expect(apart(made.audio, same.sounds[n].made.audio)).toBe(0)
      }
    }
  })

  it('is alone for a beat, and there nothing is left of the one that is tried', async () => {
    const { passage, first, second } = await both()
    const [{ bars, beatsPerBar, tempo }] = passage.piece.form
    const beat = 60 / tempo[0]
    const rest = { from: (bars * beatsPerBar - 1) * beat, to: bars * beatsPerBar * beat }
    // All that is under it has one gain, which is where the loudness of the whole puts it.
    const gains = under(first).map(({ gain }, index) => gain / under(second)[index].gain)
    for (const gain of gains) expect(gain).toBeCloseTo(gains[0], 6)
    const gain = gains[0] * 10 ** ((first.gainDb - second.gainDb) / 20)
    const upbeat = loudestOf(between(first.audio, rest.from, rest.to))
    expect(upbeat).toBeGreaterThan(0.1 * loudestOf(first.audio))
    expect(apart(first.audio, second.audio, { ...rest, gain })).toBeLessThan(0.002 * upbeat)
  })
})

// --- What a sound can play -----------------------------------------------------------------------

describe('a sound that has not every note', () => {
  const classes = (section: Section): number[] => strikesIn(section).map(({ note }) => note % 12)

  it.each(TUNEFUL)('plays all of %s, moved by whole octaves', async (role) => {
    const plain = await read(sampled(0, 127), role)
    expect(plain.said).toEqual([])
    for (const [low, high] of [
      [72, 96],
      [20, 40],
      [60, 71],
    ]) {
      const { piece, said } = await read(sampled(low, high), role)
      for (const [index, section] of piece.form.entries()) {
        const notes = strikesIn(section)
        expect(notes.length).toBe(strikesIn(plain.piece.form[index]).length)
        expect(notes.every(({ note }) => note >= low && note <= high)).toBe(true)
        expect(classes(section).sort()).toEqual(classes(plain.piece.form[index]).sort())
        expect(notes.map(({ beat }) => beat)).toEqual(
          strikesIn(plain.piece.form[index]).map(({ beat }) => beat),
        )
      }
      expect(said).toHaveLength(1)
      expect(said[0]).toContain('octave')
      expect(said[0]).toContain(`${pitchName(low)} to ${pitchName(high)}`)
    }
  })

  it('keeps the line of a phrase that fits as a whole', async () => {
    // Two octaves hold each phrase of the tune, so none of them is broken up.
    const steps = (section: Section, bar: number): number[] => {
      const notes = inBar(section, bar).map(({ note }) => note)
      return notes.slice(1).map((note, index) => note - notes[index])
    }
    const [plain] = (await read(sampled(0, 127), 'lead')).piece.form
    const [moved] = (await read(sampled(72, 96), 'lead')).piece.form
    for (const bar of [0, 1, 2]) expect(steps(moved, bar)).toEqual(steps(plain, bar))
  })

  it('takes what is known of an instrument that does not say it itself', async () => {
    const { piece, said } = await read(ofBank('felt-piano', [72, 108]), 'chords')
    const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
    expect(Math.min(...notes)).toBeGreaterThanOrEqual(72)
    expect(said.join(' ')).toContain('C5 to C8')
  })

  it('says which notes it does without, and plays the others', async () => {
    const { piece, said } = await read(sampled(60, 65), 'lead')
    const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
    expect(notes.length).toBeGreaterThan(5)
    expect(notes.every((note) => note >= 60 && note <= 65)).toBe(true)
    // From C4 to F4 there are no G, no A and no B flat, which the tune has.
    expect(said.join(' ')).toMatch(/\bG, A and Bb\b/)
    expect(said.join(' ')).toContain('C4 to F4')
  })

  it('is refused where it has none of them, with what it can be heard as', () => {
    expect(wrongOf(sampled(61, 61), 'lead')).toMatch(/C#4.*"effect"/s)
  })

  it('is heard as an effect all the same', async () => {
    const { piece } = await read(sampled(61, 61), 'effect')
    expect(piece.form.flatMap(strikesIn).map(({ note }) => note)).toEqual([61, 61])
  })

  it('strikes one drum of an instrument at a note it has', async () => {
    for (const role of ONE_DRUM) {
      const { piece } = await read(sampled(70, 74), role)
      const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
      expect(new Set(notes).size).toBe(1)
      expect(notes[0]).toBeGreaterThanOrEqual(70)
      expect(notes[0]).toBeLessThanOrEqual(74)
    }
  })
})

// --- Recordings that are struck -----------------------------------------------------------------

describe('one that is struck once', () => {
  const strikes = async (role: Role, candidate = TYPICAL[role]): Promise<number[]> => {
    const [alone] = (await read(candidate, role)).piece.form
    return inBar(alone, 1).map(({ beat }) => beat % alone.beatsPerBar)
  }

  it('is struck where it stands in a beat', async () => {
    expect((await strikes('kick'))[0]).toBe(0)
    expect(await strikes('snare')).toEqual([1, 3])
    const hats = await strikes('hats')
    expect(hats).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])
    expect((await strikes('percussion')).length).toBeGreaterThan(2)
  })

  it('is struck soft, plain and hard, and quicker at the end', async () => {
    for (const role of ONE_DRUM) {
      const [alone] = (await read(TYPICAL[role], role)).piece.form
      const bars = [0, 1, 2].map((bar) => inBar(alone, bar))
      const levels = bars.map((bar) => Math.max(...bar.map(({ velocity }) => velocity)))
      expect(levels[0], role).toBeLessThan(levels[1])
      expect(levels[1], role).toBeLessThan(levels[2])
      const apartIn = (bar: readonly Struck[]): number =>
        Math.min(...bar.slice(1).map(({ beat }, index) => beat - bar[index].beat))
      expect(apartIn(bars[2]), role).toBeLessThan(apartIn(bars[0]))
    }
  })

  it('plays its own figure where a beat is asked for', async () => {
    expect(await strikes('drums', TYPICAL.snare)).toEqual([1, 3])
    expect((await strikes('drums', TYPICAL.kick))[0]).toBe(0)
  })

  it('plays the rhythm of a tune where it has no note, and says so', async () => {
    const { piece, said } = await read(TYPICAL.effect, 'chords')
    const [alone] = piece.form
    const beats = strikesIn(alone).map(({ beat }) => beat)
    // One stroke for each chord, and not one for each of its notes.
    expect(new Set(beats).size).toBe(beats.length)
    const [plain] = (await read(TYPICAL.chords, 'chords')).piece.form
    expect(beats).toEqual([...new Set(strikesIn(plain).map(({ beat }) => beat))])
    expect(said.join(' ')).toMatch(/no note/)
  })

  it('is played once as an effect, alone and then with something under it', async () => {
    const { piece } = await read(TYPICAL.effect, 'effect')
    const [alone, together] = piece.form
    expect(strikesIn(alone).map(({ beat }) => beat)).toEqual([0])
    expect(strikesIn(together).map(({ beat }) => beat)).toEqual([0])
    // It is over before the others come in, and nobody waits for them.
    const barSec = (alone.beatsPerBar * 60) / alone.tempo[0]
    expect(alone.bars * barSec).toBeGreaterThan(0.8)
    expect(alone.bars * barSec).toBeLessThan(0.8 + barSec)
  })

  it('goes on under the others where it is a long one, and is not begun again', async () => {
    const long = { sound: recording('lib:long', { seconds: 30 }) }
    const { piece, said } = await read(long, 'texture')
    expect(strikesIn(piece.form[0]).map(({ beat }) => beat)).toEqual([0])
    expect(strikesIn(piece.form[1])).toEqual([])
    expect(said.join(' ')).toMatch(/first \d+ of its 30 s/)
  })

  it('goes on from the one into the other where it has no end', async () => {
    const rain = { sound: recording('lib:rain', { seconds: 12, loop: 'bed' }, { role: 'texture' }) }
    const { piece, said } = await read(rain, 'texture')
    for (const { lines } of piece.form) {
      expect(lines.get(IT)).toEqual([expect.objectContaining({ kind: 'hold' })])
    }
    expect(said).toEqual([])
  })
})

describe('an instrument that is heard as an effect', () => {
  it.each(['effect', 'texture'] as const)('holds one note, and one more as %s', async (role) => {
    const { piece } = await read(ofBank('outdoors'), role)
    for (const section of piece.form) {
      const notes = strikesIn(section)
      expect(notes).toHaveLength(1)
      expect(notes[0].beats).toBeGreaterThanOrEqual(1.5 * section.beatsPerBar)
    }
  })
})

// --- Kits ----------------------------------------------------------------------------------------

describe('a kit', () => {
  const drumsIn = (section: Section, { drums = {} }: PartSound): Set<string> => {
    const names = new Map(Object.entries(drums).map(([name, note]) => [note, name]))
    return new Set(strikesIn(section).map(({ note }) => names.get(note) ?? `${note}`))
  }

  it('plays a beat with its low drum, its snare and its hats', async () => {
    const candidate = ofBank('drum-kit')
    const { piece, said } = await read(candidate, 'drums')
    const three = new Set(['kick', 'snare', 'closed hat'])
    for (const section of piece.form) expect(drumsIn(section, candidate.sound)).toEqual(three)
    expect(said).toEqual([])
  })

  it('plays what it has instead where it lacks one of them, and says which', async () => {
    const candidate = ofBank('glitch-kit')
    const { piece, said } = await read(candidate, 'drums')
    const used = drumsIn(piece.form[0], candidate.sound)
    expect(used.size).toBe(3)
    expect(said).toHaveLength(1)
    for (const drum of used) expect(said[0]).toContain(`"${drum}"`)
  })

  it('takes what is nearest to a drum before anything else', async () => {
    const drums = { bell: 40, clap: 41, 'low tom': 42, ride: 43 }
    const candidate = { sound: { ...ofBank('drum-kit').sound, id: 'lib:kit', name: 'Kit', drums } }
    const { piece } = await read(candidate, 'drums')
    expect(drumsIn(piece.form[0], candidate.sound)).toEqual(new Set(['clap', 'low tom', 'ride']))
  })

  it('has as many rows as it has drums', async () => {
    const drums = { kick: 36, snare: 38 }
    const candidate = { sound: { ...ofBank('drum-kit').sound, id: 'lib:kit', name: 'Kit', drums } }
    const { piece } = await read(candidate, 'drums')
    expect(drumsIn(piece.form[0], candidate.sound)).toEqual(new Set(['kick', 'snare']))
  })

  it.each([
    ['kick', 'kick'],
    ['snare', 'snare'],
    ['hats', 'closed hat'],
    ['percussion', 'low tom'],
  ] as const)('plays one of its drums where only that is asked for: %s', async (role, drum) => {
    const candidate = ofBank('drum-kit')
    const { piece } = await read(candidate, role)
    for (const section of piece.form) {
      expect(drumsIn(section, candidate.sound)).toEqual(new Set([drum]))
    }
  })

  it('is refused as a drum it has not, and as anything with notes', () => {
    expect(wrongOf(ofBank('glitch-kit'), 'snare')).toMatch(/no snare.*"drums"/s)
    expect(wrongOf(ofBank('drum-kit'), 'chords')).toMatch(/"drums"/)
    expect(wrongOf(ofBank('drum-kit'), 'texture')).toMatch(/"drums"/)
  })
})

// --- Loops ---------------------------------------------------------------------------------------

describe('a loop', () => {
  it.each([
    [90, 8],
    [140, 8],
    [140, 16],
    [60, 4],
  ])('at %i BPM is played at its own tempo, with nothing under it', async (bpm, beats) => {
    const candidate = loopOf(bpm, beats, { key: null })
    const { piece, seconds, issues } = await read(candidate, 'drums')
    expect(issues).toEqual([])
    expect(piece.parts.map(({ name }) => name)).toEqual([IT])
    expect(piece.form.every(({ tempo }) => tempo[0] === bpm && tempo[1] === bpm)).toBe(true)
    expect(piece.parts[0].sends.size).toBe(0)
    expect(seconds).toBeGreaterThan(5)
    expect(seconds).toBeLessThan(11.5)
    const bars = seconds / ((4 * 60) / bpm)
    expect(bars).toBeCloseTo(Math.round(bars), 6)
  })

  it('is heard as it is, to the sample, and is over at the end of a bar', async () => {
    const candidate = loopOf(90, 8, { key: null })
    const passage = await read(candidate, 'drums')
    const { audio } = await rendered(passage)
    const { plays } = candidate.sound
    const [own] = plays.kind === 'recording' ? await plays.takes() : []
    // Its first round but for the first and the last hundredth of a second, in which it is let in.
    const gain = loudestOf(audio) / loudestOf(own)
    const round = { from: 0.01, to: (8 * 60) / 90 - 0.01, gain }
    expect(apart(audio, own, round)).toBeLessThan(1e-4 * loudestOf(audio))
    // At the end of its bar it is let go before it is struck again, and then there is nothing.
    const after = (seconds: number): number =>
      loudestOf(between(audio, passage.seconds + seconds, Infinity))
    expect(loudestOf(between(audio, passage.seconds - 0.1, passage.seconds))).toBeGreaterThan(0)
    expect(after(0)).toBeLessThan(0.2 * loudestOf(audio))
    expect(after(0.031)).toBe(0)
    expect(audio.channels[0].length / audio.sampleRate).toBeLessThan(passage.seconds + 0.1)
  })

  it('that has three beats to a bar is over at the end of one of those', async () => {
    const { piece, seconds } = await read(loopOf(120, 6, { key: null }), 'drums')
    expect(piece.form[0].beatsPerBar).toBe(3)
    expect(seconds / 1.5).toBeCloseTo(Math.round(seconds / 1.5), 6)
  })

  it('of which nothing says the tempo is played as it is too', async () => {
    const seconds = 4.1
    const candidate = {
      sound: recording('lib:nobody-knows', { seconds, loop: { seconds, hits: true } }),
    }
    const { piece } = await read(candidate, 'texture')
    const [{ tempo, bars, beatsPerBar }] = piece.form
    // Whole rounds of it make whole bars.
    const rounds = (bars * beatsPerBar * 60) / tempo[0] / seconds
    expect(rounds).toBeCloseTo(Math.round(rounds), 6)
    expect(tempo[0]).toBeGreaterThan(70)
    expect(tempo[0]).toBeLessThan(160)
  })

  it('that rings on after its last beat is heard up to that beat', async () => {
    const candidate = loopOf(120, 8, { key: null, tail: 0.6 })
    const { piece } = await read(candidate, 'drums')
    expect(piece.form[0].lines.get(IT)).toEqual([
      expect.objectContaining({ kind: 'cut', speed: 1 }),
    ])
    expect(piece.form[0].tempo[0]).toBeCloseTo(120, 6)
  })

  it('says how much of a long one is heard', async () => {
    const { said, seconds } = await read(loopOf(120, 64, { key: null }), 'drums')
    expect(seconds).toBeLessThan(11.5)
    expect(said.join(' ')).toMatch(/first 4 of its 16 bars/)
  })

  it.each([90, 140])('at %i BPM is fitted to a tempo that is given', async (bpm) => {
    const { piece, issues } = await read(loopOf(bpm, 8, { key: null }), 'drums', { tempo: 120 })
    expect(piece.form.every(({ tempo }) => tempo[0] === 120)).toBe(true)
    const [alone, together] = piece.form
    expect(underIn(alone)).toEqual([])
    expect(underIn(together).length).toBeGreaterThanOrEqual(2)
    expect(underIn(together)).not.toContain('drums')
    expect(issues.join(' ')).toMatch(/is a loop: it holds 8 beats.*to play at 120/)
  })

  it('with notes in it has the first note of its key under it, and a beat', async () => {
    const seconds = 4
    const loop = { seconds, tempo: 120, beats: 8, hits: false }
    const inA = recording(
      'lib:in-a',
      { seconds, loop: { ...loop, key: { root: 9, mode: 'minor' } } },
      { role: 'chords' },
    )
    const { piece, issues } = await read({ sound: inA }, 'chords', { tempo: 120, key: 'C minor' })
    expect(issues.join(' ')).toMatch(/moved up 3 semitones, from A minor to C minor/)
    expect(piece.key).toMatchObject({ root: 0 })
    const [, together] = piece.form
    expect(underIn(together).sort()).toEqual(['bass', 'drums'])
    expect(together.chords.map(({ chord }) => chord?.root)).toEqual(together.chords.map(() => 0))

    // With no key for it nothing is said to be in tune with it.
    const nobodyKnows = recording('lib:any', { seconds, loop }, { role: 'chords' })
    const other = await read({ sound: nobodyKnows }, 'chords', { tempo: 120 })
    expect(underIn(other.piece.form[1])).toEqual(['drums'])
  })

  it('is fitted to a key alone at its own tempo', async () => {
    const seconds = 4
    const loop = { seconds, tempo: 120, beats: 8, hits: false }
    const inA = recording('lib:in-a', {
      seconds,
      loop: { ...loop, key: { root: 9, mode: 'minor' } },
    })
    const { piece } = await read({ sound: inA }, 'pad', { key: 'D minor' })
    expect(piece.form[1].tempo[0]).toBe(120)
    expect(underIn(piece.form[1]).length).toBeGreaterThan(0)
  })

  it.each([0.1, 400])('of %d s that no tempo makes whole beats of is refused', (seconds) => {
    const odd = { sound: recording('lib:odd', { seconds, loop: { seconds, hits: true } }) }
    expect(wrongOf(odd, 'drums')).toMatch(
      new RegExp(`does not go round: it lasts ${seconds} s.*20.*300`),
    )
  })

  it('that cannot be brought to a tempo is refused with those it can', () => {
    const wrong = wrongOf(loopOf(60, 8, { key: null }), 'drums', { tempo: 90 })
    expect(wrong).toMatch(/from 68 to 112 BPM would fit/)
    expect(wrong).toMatch(/Leave out "tempo"/)
  })
})

describe('what a report says of a passage', () => {
  it.each([
    [
      '"it" plays and makes no sound that can be heard',
      'It plays and makes no sound that can be heard.',
    ],
    [
      '"it" is covered in together: 2% of its loudness is left beside the rest, where 6% is the least, most of it lost to "chords" between 220 and 890 Hz',
      'It is covered where the others play: 2% of its loudness is left beside the rest, where 6% is the least, most of it lost to the piano between 220 and 890 Hz.',
    ],
    [
      '"it" is as strong as "bass" under 112 Hz, where that one lives',
      'It is as strong as the bass under 112 Hz, where that one lives.',
    ],
    [
      '"pad" is 3 dB stronger than "it" under 112 Hz in alone and together',
      'The organ is 3 dB stronger than it under 112 Hz where it is alone and where the others play.',
    ],
    ['"it" is far away most of the time.', 'It is far away most of the time.'],
  ])('is told with none of the names in it: %s', (said, told) => {
    expect(inPlainWords(said)).toBe(told)
  })
})

describe('a preset', () => {
  it('goes by its own id where it is one of the bank', async () => {
    const { document } = await read(ofBank('acid-dub-weight'), 'bass')
    expect(partsOf(document)[IT]).toMatchObject({ sound: 'acid-dub-weight' })
    expect(partsOf(document)[IT]).not.toHaveProperty('preset')
  })
})
