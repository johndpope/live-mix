// The passages that sounds are heard through: that there is one for everything
// a sound can be heard as, that nothing in it changes from one sound to the
// next but the sound, and that every sound is given what it can play.

import { describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import {
  alongSaid,
  type Candidate,
  type FitTo,
  inPlainWords,
  type Instead,
  type IsOut,
  passageFor,
} from '../listening/passages'
import { pitchName } from '../music'
import { type Role, ROLES } from '../piece'
import { checkPiece } from '../piece/check'
import { type PartSound, type Piece, type Section } from '../piece/format'
import { renderPiece } from '../piece/render'
import { groupOf, placeOf } from '../piece/roles'
import { timelineOf } from '../piece/clock'
import { bankSound } from '../piece/sounds'
import { heardPiece } from '../report/heard'
import { measureSound } from '../report/measure'
import { codeIn, fileText, tablesOn } from './docs-pages'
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
/** Those of them that never play two notes at once. */
const ONE_AT_A_TIME = ['lead', 'voice', 'bass', 'pluck', 'bell'] as const
/** The drums that are heard one at a time. */
const ONE_DRUM = ['kick', 'snare', 'hats', 'percussion'] as const

/** An instrument of a person's own that has these keys and no others. */
const sampled = (low: number, high: number): Candidate => ({
  sound: { ...ofBank('organ').sound, id: 'lib:sampled', name: 'Sampled', range: [low, high] },
})

/** From where to where such a sound can go, from three octaves and a half to five notes. */
const FEW = [
  ...[24, 42].flatMap((low) => [54, 60, 66].map((high) => [low, high] as const)),
  ...[54, 66, 72].map((low) => [low, low + 24] as const),
  ...[0, 20, 48, 60, 65].map((low) => [low, low + 11] as const),
  [62, 66] as const,
]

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
  readonly instead: Instead
  readonly piece: Piece
  /** What a piece has to say of it. */
  readonly issues: readonly string[]
  readonly seconds: number
}

/** The passage of a sound as a piece reads it. */
async function read(candidate: Candidate, as: Role, fit?: FitTo, isOut?: IsOut): Promise<Read> {
  const passage = passageFor(candidate, as, fit, isOut)
  if ('wrong' in passage) throw new Error(passage.wrong)
  const { document, said, instead } = passage
  const { piece, issues } = await checkPiece(document, { finder: finderOf(candidate.sound) })
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const { seconds } = timelineOf(piece)
  return { document, said, instead, piece, issues: issues.map(issueLine), seconds }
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

/** The highest of what is struck at once, one stroke after another: the line that is followed. */
const lineOf = (strikes: readonly Struck[]): Struck[] =>
  [...new Set(strikes.map(({ beat }) => beat))].map((beat) =>
    strikes
      .filter((each) => each.beat === beat)
      .reduce((top, each) => (each.note > top.note ? each : top)),
  )

/** What a part plays in a section, whichever it is. */
const notesOf = ({ lines }: Section, part: string): readonly Struck[] =>
  (lines.get(part) ?? []).flatMap((line) => (line.kind === 'notes' ? line.notes : []))

/** The parts that play something in a section, beside the sound that is tried. */
const underIn = ({ lines }: Section): string[] =>
  [...lines].filter(([name, its]) => name !== IT && its.length > 0).map(([name]) => name)

/** All of a passage from its first beat to its last: what the sound that is tried plays, and the notes under it. */
function heardIn({ piece }: Read): { its: Struck[]; under: Struck[] } {
  const [alone, together] = piece.form
  const later = (each: Struck): Struck => ({
    ...each,
    beat: each.beat + alone.bars * alone.beatsPerBar,
  })
  const under = underIn(together).filter((name) => name !== 'drums')
  return {
    its: [...strikesIn(alone), ...strikesIn(together).map(later)],
    under: under.flatMap((name) => notesOf(together, name).map(later)),
  }
}

const isTogether = (one: Struck, other: Struck): boolean =>
  one.beat < other.beat + other.beats && other.beat < one.beat + one.beats

/** Each two of them that sound together a semitone from one another, or as much and some octaves. */
const rubsIn = (notes: readonly Struck[], others: readonly Struck[]): string[] =>
  others.flatMap((one) =>
    notes
      .filter((each) => isTogether(each, one) && Math.abs(each.note - one.note) % 12 === 1)
      .map((each) => `${pitchName(each.note)} beside ${pitchName(one.note)}`),
  )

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
  it.each(ROLES)('%s is about eleven seconds that a piece takes as they stand', async (role) => {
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

  it.each(ROLES)('%s has as much of one room as what is under it, at -14 dB', async (role) => {
    const { document, piece } = await read(TYPICAL[role], role)
    const [first, ...others] = piece.parts.map(({ sends }) => [...sends])
    expect(first).toHaveLength(1)
    expect(others).toEqual(others.map(() => first))
    for (const [name, part] of Object.entries(partsOf(document))) {
      expect(part, name).toMatchObject({ send: { room: -14 } })
    }
  })

  it.each(ROLES)('%s is played by a hand, at a pace that is the same for all', async (role) => {
    const { document, piece, seconds } = await read(TYPICAL[role], role)
    expect(document.performing).toEqual({ bend: 0, close: 0 })
    const beats = piece.form.reduce((sum, { bars, beatsPerBar }) => sum + bars * beatsPerBar, 0)
    const timeline = timelineOf(piece)
    for (const share of [0.25, 0.5, 0.75, 1]) {
      expect(timeline.beatAt(share * seconds)).toBeCloseTo(share * beats, 6)
    }
  })

  it.each(TUNEFUL)(
    '%s begins soft, and is fullest and highest before the others come',
    async (role) => {
      const [alone] = (await read(TYPICAL[role], role)).piece.form
      const line = lineOf(strikesIn(alone))
      const [last] = line.slice(-1)
      expect(mean(inBar(alone, 0).map(({ velocity }) => velocity))).toBeLessThan(0.55)
      expect(last.velocity).toBeGreaterThan(0.75)
      for (const each of line.slice(0, -1)) {
        expect(each.velocity).toBeLessThan(last.velocity)
        expect(each.note).toBeLessThan(last.note)
      }
    },
  )

  it.each<[role: Role, beats: number]>([
    ['lead', 1],
    ['voice', 1],
    ['bass', 1],
    ['pluck', 1],
    ['bell', 1],
    ['chords', 0.5],
    ['pad', 0],
    ['drone', 0],
  ])(
    '%s rests for %f beats before its last bars, while the others come in',
    async (role, beats) => {
      const [alone] = (await read(TYPICAL[role], role)).piece.form
      const ends = strikesIn(alone).map((each) => each.beat + each.beats)
      expect(alone.bars * alone.beatsPerBar - Math.max(...ends)).toBe(beats)
    },
  )

  it.each([...TUNEFUL, 'drone'] as const)('%s has nothing under it that rubs', async (role) => {
    const { its, under } = heardIn(await read(TYPICAL[role], role))
    expect(under.length).toBeGreaterThan(0)
    expect(rubsIn(its, under)).toEqual([])
  })

  it.each([...TUNEFUL, 'drone'] as const)(
    '%s has no two notes of its own that rub, however few a sound has',
    async (role) => {
      for (const [low, high] of [[0, 127] as const, ...FEW]) {
        const { its } = heardIn(await read(sampled(low, high), role))
        expect(its.length, `${low} to ${high}`).toBeGreaterThan(1)
        expect(rubsIn(its, its), `${low} to ${high}`).toEqual([])
      }
    },
  )

  it('is played an octave higher by a bell than by what is plucked, bar for bar', async () => {
    const bars = async (role: Role): Promise<number[][]> => {
      const { its } = heardIn(await read(TYPICAL[role], role))
      return [0, 1, 2, 3].map((bar) => {
        const notes = its.filter(({ beat }) => Math.floor(beat / 4) === bar).map(({ note }) => note)
        return [Math.min(...notes), Math.max(...notes)]
      })
    }
    const [plucked, bell] = await Promise.all([bars('pluck'), bars('bell')])
    expect(bell).toEqual(plucked.map((ends) => ends.map((note) => note + 12)))
  })

  it('never lets a drone stop: what it comes home on goes on while the others come in', async () => {
    const { its } = heardIn(await read(TYPICAL.drone, 'drone'))
    const at = (beat: number): number[] =>
      its
        .filter((each) => each.beat <= beat && beat < each.beat + each.beats)
        .map(({ note }) => note)
    // They come in on the last beat of the second bar.
    expect(at(7.5)).toHaveLength(2)
    expect(at(8)).toEqual(at(7.5))
  })

  it('gives what rings for seconds no note that is a semitone from the one before', async () => {
    const { form } = (await read(TYPICAL.bell, 'bell')).piece
    const notes = form.flatMap(strikesIn).map(({ note }) => note)
    const steps = notes.slice(1).map((note, n) => Math.abs(note - notes[n]))
    expect(Math.min(...steps)).toBeGreaterThan(1)
  })

  it('gives what rings for seconds nothing that rings on into a last chord it is no part of', async () => {
    const { piece } = await read(TYPICAL.bell, 'bell')
    const [, together] = piece.form
    const its = strikesIn(together)
    const last = (together.bars - 1) * together.beatsPerBar
    // What was struck in the half bar before it is still about as loud.
    const ringing = its.filter(({ beat }) => beat >= last - 2 && beat < last)
    const others = underIn(together).flatMap((name) => notesOf(together, name))
    const home = [...its, ...others].filter(({ beat, beats }) => beat + beats > last)
    expect([ringing.length > 1, home.length > 3]).toEqual([true, true])
    const rubs = ringing.flatMap((one) =>
      home
        .filter(({ note }) => Math.abs(note - one.note) % 12 === 1)
        .map(({ note }) => `${pitchName(one.note)} into ${pitchName(note)}`),
    )
    expect(rubs).toEqual([])
  })

  it.each(TUNEFUL)('%s is one line, with no note that stands out of it', async (role) => {
    const { form } = (await read(TYPICAL[role], role)).piece
    // A chord that is held for a bar comes too seldom to be a step of a line.
    if (role === 'pad') return
    for (const section of form) {
      const line = lineOf(strikesIn(section))
      const steps = line.slice(1).map(({ velocity }, n) => Math.abs(velocity - line[n].velocity))
      expect(Math.max(...steps) * 127).toBeLessThanOrEqual(13.001)
    }
  })

  it.each(ONE_AT_A_TIME)(
    '%s is struck harder as it goes up and softer as it goes down, where it is alone',
    async (role) => {
      const [alone] = (await read(TYPICAL[role], role)).piece.form
      const line = strikesIn(alone)
      const against = line.slice(1).filter(({ note, velocity }, n) => {
        const isUp = note >= line[n].note
        return isUp ? velocity <= line[n].velocity : velocity >= line[n].velocity
      })
      expect(against.map(({ beat, note }) => `${pitchName(note)} on ${beat}`)).toEqual([])
    },
  )

  it.each([...TUNEFUL, 'drone'] as const)('%s comes home with the others', async (role) => {
    const { piece } = await read(TYPICAL[role], role)
    const [, together] = piece.form
    const last = inBar(together, together.bars - 1)
    // It ends on what it holds: nothing is struck once the others have come to rest.
    const [ending] = last.slice(-1)
    expect(ending ? ending.beat + ending.beats : 8).toBe(8)
    const home = [...last, ...underIn(together).flatMap((name) => notesOf(together, name))]
      .filter(({ beat }) => beat >= 4)
      .filter((each) => !notesOf(together, 'drums').includes(each))
    // F, and what lies over it in thirds.
    for (const { note } of home) expect([5, 9, 0, 4, 7]).toContain(note % 12)
  })

  it('is given to a drone in notes that go on, each higher than the one before', async () => {
    const [alone] = (await read(TYPICAL.drone, 'drone')).piece.form
    const notes = strikesIn(alone)
    const [first] = notes
    expect(first.velocity).toBeLessThan(0.55)
    expect(first.beats).toBeGreaterThan(1.5 * alone.beatsPerBar)
    expect(notes.every(({ beats }) => beats >= 3)).toBe(true)
    expect([...notes].sort((a, b) => a.note - b.note)).toEqual(notes)
    expect(Math.max(...notes.map(({ velocity }) => velocity))).toBeGreaterThan(0.75)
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

  it('is over with its last bar, however long its sounds ring', async () => {
    const pad = await read(TYPICAL.pad, 'pad')
    const loop = await read(loopOf(90, 8, { key: null }), 'drums', { tempo: 120 })
    for (const passage of [pad, loop]) {
      const { audio } = await rendered(passage)
      expect(audio.channels[0].length / audio.sampleRate).toBeLessThan(passage.seconds + 0.1)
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
  const rolesUnder = async (role: Role): Promise<Role[]> => {
    const { parts } = (await read(TYPICAL[role], role)).piece
    return parts.filter(({ name }) => name !== IT).map((part) => part.role)
  }

  const told = tablesOn(fileText('docs/report.md')).get('table: passages')?.rows ?? []

  it.each(ROLES)('is what the page says of %s', async (role) => {
    const rows = told.filter(([roles]) => codeIn(roles).includes(role))
    expect(rows).toHaveLength(1)
    const { document } = await read(TYPICAL[role], role)
    const under = Object.entries(partsOf(document)).flatMap(([name, part]) => {
      const { sound, preset } = part as { sound: string; preset?: string }
      return name === IT ? [] : [preset === undefined ? sound : `${sound}: ${preset}`]
    })
    expect(under).toEqual(codeIn(rows[0][2]))
  })

  it('goes down with a tune that is over it, and is struck softer all the way', async () => {
    for (const role of ['lead', 'voice'] as const) {
      const { form } = (await read(TYPICAL[role], role)).piece
      const [, together] = form
      const piano = lineOf(notesOf(together, 'chords'))
      const levels = piano.map(({ velocity }) => velocity)
      expect(levels.length).toBeGreaterThan(2)
      expect(levels.slice(1).every((level, n) => level < levels[n])).toBe(true)
      for (const { beat, velocity } of piano) {
        const over = strikesIn(together).find((each) => each.beat === beat)
        expect(over?.velocity, `${role} on ${beat}`).toBeGreaterThan(velocity)
      }
    }
  })

  it('holds nothing that is struck over it, where only the start of that would be heard', async () => {
    for (const role of ['pluck', 'bell'] as const) {
      const [, together] = (await read(TYPICAL[role], role)).piece.form
      const organ = notesOf(together, 'pad')
      expect(organ.length).toBeGreaterThan(2)
      const same = strikesIn(together).filter((one) =>
        organ.some((each) => isTogether(one, each) && each.note === one.note),
      )
      expect(same.map(({ note }) => pitchName(note))).toEqual([])
    }
  })

  it.each(['pluck', 'bell'] as const)('is held where that is struck as %s', async (role) => {
    const under = await rolesUnder(role)
    expect(under).toContain('pad')
    expect(under).not.toContain('chords')
  })

  it.each(['chords', 'pad', 'drone'] as const)('has a beat where that is %s', async (role) => {
    expect(await rolesUnder(role)).toContain('drums')
  })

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
  /** What is said of one with these where notes of its passage are moved. */
  const movedIn = (ends: string): string =>
    `It has ${ends}, so notes of the passage are moved by whole octaves.`
  const NARROW = [
    [72, 96],
    [20, 40],
    [60, 71],
    // As low as notes go, where the name of one has a minus in it: A-1.
    [0, 13],
  ] as const

  it.each(ONE_AT_A_TIME)('plays all of %s, moved by whole octaves', async (role) => {
    const plain = await read(sampled(0, 127), role)
    expect(plain.said).toEqual([])
    for (const [low, high] of NARROW) {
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

  it.each(['chords', 'pad'] as const)(
    'plays all of %s so, but for the notes of a chord that would rub there',
    async (role) => {
      const plain = heardIn(await read(sampled(0, 127), role)).its
      const isSame = (one: Struck, other: Struck): boolean =>
        one.beat === other.beat && one.note % 12 === other.note % 12
      for (const [low, high] of NARROW) {
        const { its, under } = heardIn(await read(sampled(low, high), role))
        expect(its.every(({ note }) => note >= low && note <= high)).toBe(true)
        // It strikes what it does with every note, and on each beat it does.
        expect(its.filter((one) => !plain.some((each) => isSame(one, each)))).toEqual([])
        const beats = (all: readonly Struck[]): Set<number> => new Set(all.map(({ beat }) => beat))
        expect(beats(its)).toEqual(beats(plain))
        // What is missing is a semitone from something that is heard then, up or down.
        const missing = plain.filter((one) => !its.some((each) => isSame(one, each)))
        const needless = missing.filter(
          (one) =>
            ![...its, ...under].some(
              (each) =>
                isTogether(one, each) && [1, 11].includes(Math.abs(each.note - one.note) % 12),
            ),
        )
        expect(needless.map(({ beat, note }) => `${pitchName(note)} on ${beat}`)).toEqual([])
      }
    },
  )

  it.each<[role: Role, low: number, high: number, octaves: number]>([
    ['lead', 24, 66, -1],
    ['voice', 60, 108, 1],
    ['chords', 24, 66, -1],
    ['pluck', 60, 108, 1],
    ['bell', 24, 72, -2],
    ['bass', 60, 108, 3],
    ['pad', 54, 108, 1],
    ['drone', 24, 54, -1],
    // Down to an F0, which is still heard as a note.
    ['drone', 0, 35, -3],
  ])(
    'plays all of %s as one, from %i to %i, where it has it in other octaves',
    async (role, low, high, octaves) => {
      const [plain, few] = await Promise.all([
        read(sampled(0, 127), role),
        read(sampled(low, high), role),
      ])
      // Not one phrase is higher or lower beside the next than it is written.
      expect(few.piece.form.map(strikesIn)).toEqual(
        plain.piece.form.map((section) =>
          strikesIn(section).map((each) => ({ ...each, note: each.note + 12 * octaves })),
        ),
      )
      expect(few.said).toHaveLength(1)
    },
  )

  it.each<[role: Role, low: number, high: number, last: string]>([
    // As one it would end on F4 beside the E4 of the piano, and an octave lower on A3 beside its Bb3.
    ['bass', 48, 108, 'F3'],
    ['lead', 24, 76, 'A4'],
  ])(
    'plays %s phrase by phrase, from %i to %i, where all of it as one would rub',
    async (role, low, high, last) => {
      const passage = await read(sampled(low, high), role)
      const { its, under } = heardIn(passage)
      expect(rubsIn(its, under)).toEqual([])
      expect(pitchName(its[its.length - 1].note)).toBe(last)
    },
  )

  it('keeps the line of a phrase that fits as a whole', async () => {
    // Two octaves hold each phrase of the tune, so none of them is broken up.
    const steps = (section: Section, bar: number): number[] => {
      const notes = inBar(section, bar).map(({ note }) => note)
      return notes.slice(1).map((note, index) => note - notes[index])
    }
    const [plain] = (await read(sampled(0, 127), 'lead')).piece.form
    const [moved] = (await read(sampled(72, 96), 'lead')).piece.form
    for (const bar of [0, 1]) expect(steps(moved, bar)).toEqual(steps(plain, bar))
  })

  /** What is struck at once in a passage, one stroke after another, each from its lowest note. */
  const strokesOf = ({ piece }: Read): string[] =>
    piece.form.flatMap((section) => {
      const all = strikesIn(section)
      return [...new Set(all.map(({ beat }) => beat))].map((beat) =>
        all
          .filter((each) => each.beat === beat)
          .map(({ note }) => pitchName(note, true))
          .join(' '),
      )
    })

  it('keeps a chord together where a phrase of them does not fit', async () => {
    // Both of the last chords fit into it, but not in the same octave.
    expect(strokesOf(await read(sampled(58, 79), 'pad')).slice(2)).toEqual([
      'Bb3 D4 F4 A4',
      'A4 C5 E5 G5',
    ])
  })

  it.each<[role: Role, low: number, high: number, played: string[], said: string]>([
    // A seventh that lies under its root is a semitone from it. The last chord has none.
    [
      ...(['pad', 60, 71] as const),
      ['C4 F4 A4', 'D4 F4 Bb4', 'D4 F4 Bb4', 'C4 E4 G4 A4'],
      'It has C4 to B4, so E and A are left out of chords where they would clash with another note.',
    ],
    // The tune keeps each of its notes, and what carries it makes room.
    [
      ...(['chords', 60, 71] as const),
      [
        ...['C4 E4 A4', 'D4', 'C4 F4 A4', 'C4 E4 A4', 'D4', 'D4 F4 Bb4'],
        ...['D4 F4 Bb4', 'C4', 'D4 E4 A4', 'G4', 'C4 E4 G4 A4'],
      ],
      'It has C4 to B4, so F, A and Bb are left out of chords where they would clash with another note.',
    ],
    // The note that lies on stays, and what comes over it makes room.
    [
      ...(['drone', 60, 71] as const),
      ['F4', 'A4', 'C4', 'C4 F4'],
      'It has C4 to B4, so E is left out of chords where it would clash with another note.',
    ],
    // So low it is among the notes of the bass, which are the same for every sound.
    [
      ...(['pad', 24, 54] as const),
      ['F1 A1 C2 E2', 'F1 Bb1 D2', 'Bb1 D2 F2 A2', 'A1 C2 G2'],
      'It has C1 to F#3, so E and A are left out of chords where they would clash with another note.',
    ],
    // There is no lower octave than this one, and it is an octave like any other.
    [
      ...(['pad', 0, 11] as const),
      ['C-1 F-1 A-1', 'D-1 F-1 Bb-1', 'D-1 F-1 Bb-1', 'C-1 G-1 A-1'],
      'It has C-1 to B-1, so E and A are left out of chords where they would clash with another note.',
    ],
    [
      ...(['drone', 0, 11] as const),
      ['F-1', 'A-1', 'C-1', 'C-1 F-1'],
      'It has C-1 to B-1, so E is left out of chords where it would clash with another note.',
    ],
  ])(
    'does without a note of a chord that would rub, and says so: %s from %i to %i',
    async (role, low, high, played, sentence) => {
      const passage = await read(sampled(low, high), role)
      expect(strokesOf(passage)).toEqual(played)
      expect(passage.said).toEqual([movedIn(`${pitchName(low)} to ${pitchName(high)}`), sentence])
      const { its, under } = heardIn(passage)
      expect(rubsIn(its, under)).toEqual([])
    },
  )

  it.each<[role: Role, low: number, high: number, moved: string[], told: string[]]>([
    // It has no F5, which is heard once, and by itself.
    ['lead', 57, 76, ['F4 on 6'], [movedIn('A3 to E5')]],
    // Here the F4 that is played for it is one of the tune's own notes, on other beats.
    ['pluck', 46, 76, ['F4 on 6'], [movedIn('A#2 to E5')]],
    // It has no G4 for the last chord of all. An A4 would be a semitone under a Bb3.
    [
      ...(['pad', 48, 66] as const),
      ['G3 on 12'],
      [
        movedIn('C3 to F#4'),
        'It has C3 to F#4, so A is left out of chords where it would clash with another note.',
      ],
    ],
    // With a G4 that A4 is all that would be moved, and it is left out.
    [
      ...(['pad', 48, 67] as const),
      [],
      ['It has C3 to G4, so A is left out of chords where it would clash with another note.'],
    ],
    // So is an E4 here, which would be a semitone under the F3 that lies on.
    [
      ...(['drone', 42, 60] as const),
      [],
      ['It has F#2 to C4, so E is left out of chords where it would clash with another note.'],
    ],
  ])(
    'is said to be moved where a note that is played was, and only there: %s from %i to %i',
    async (role, low, high, moved, told) => {
      const plain = heardIn(await read(sampled(0, 127), role)).its
      const passage = await read(sampled(low, high), role)
      const elsewhere = heardIn(passage).its.filter(
        (one) => !plain.some((each) => each.beat === one.beat && each.note === one.note),
      )
      expect(elsewhere.map(({ note, beat }) => `${pitchName(note)} on ${beat}`)).toEqual(moved)
      expect(passage.said).toEqual(told)
    },
  )

  it.each<[role: Role, low: number, high: number, played: string[]]>([
    // As one it would lie on F-1, which swings eleven times a second.
    ['drone', 0, 27, ['F0', 'A0', 'C1', 'F0 C1']],
    [
      ...(['lead', 0, 29] as const),
      [
        ...['E1', 'D1', 'C1', 'A0', 'E0', 'G0', 'A0', 'C1', 'F1'],
        ...['D1', 'C1', 'A0', 'G0', 'A0'],
      ],
    ],
  ])(
    'plays %s from %i to %i phrase by phrase, where all of it as one is too low to be heard',
    async (role, low, high, played) => {
      expect(strokesOf(await read(sampled(low, high), role))).toEqual(played)
    },
  )

  it('takes what is known of an instrument that does not say it itself', async () => {
    const { piece, said } = await read(ofBank('felt-piano', [72, 108]), 'chords')
    const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
    expect(Math.min(...notes)).toBeGreaterThanOrEqual(72)
    expect(said.join(' ')).toContain('C5 to C8')
    // One that says it itself is believed.
    const own = await read({ ...sampled(60, 71), range: [0, 127] }, 'chords')
    expect(own.said.join(' ')).toContain('C4 to B4')
  })

  it.each<[role: Role, played: string[]]>([
    ['effect', ['A5', 'C6']],
    ['texture', ['A5', 'C6']],
    ['kick', ['C5']],
    ['drums', ['C5']],
  ])('takes what is known of one that is heard as %s', async (role, played) => {
    const { piece, said } = await read(ofBank('felt-piano', [72, 108]), role)
    const names = piece.form.flatMap(strikesIn).map(({ note }) => pitchName(note))
    expect([...new Set(names)]).toEqual(played)
    expect(said).toEqual([movedIn('C5 to C8')])
  })

  it('says which notes it does without, and plays the others', async () => {
    const { piece, said } = await read(sampled(60, 65), 'lead')
    const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
    expect(notes.length).toBeGreaterThan(5)
    expect(notes.every((note) => note >= 60 && note <= 65)).toBe(true)
    // From C4 to F4 there are no G and no A, which the tune has.
    expect(said.join(' ')).toMatch(/\bG and A\b/)
    expect(said.join(' ')).toContain('C4 to F4')
    // Where one is left out it is silent for as long, and all others come when they do in the tune.
    const plain = await read(sampled(0, 127), 'lead')
    const left = piece.form.flatMap((section, index) => {
      const heard = strikesIn(section)
      const all = strikesIn(plain.piece.form[index])
      expect(heard.length).toBeLessThan(all.length)
      return heard.map(({ beat, note }) =>
        all.some((each) => each.beat === beat && each.note % 12 === note % 12),
      )
    })
    expect(left).toEqual(left.map(() => true))
  })

  it('is left alone with the note that lies on where nothing else has room over it', async () => {
    const { its } = heardIn(await read(sampled(62, 66), 'drone'))
    expect(its.map(({ beat, beats, note }) => [beat, beats, note])).toEqual([
      [0, 8, 65],
      [8, 8, 65],
    ])
  })

  it('says so of one of them alone', async () => {
    const { said } = await read(sampled(62, 69), 'lead')
    expect(said).toContain('It has D4 to A4, so C is left out.')
  })

  it.each([
    // It has no C sharp at all, and an F only while it is heard alone.
    [61, 'C#4'],
    [65, 'F4'],
  ])('is refused where it has too few of them, with what it can be heard as: %i', (note, name) => {
    expect(wrongOf(sampled(note, note), 'lead')).toBe(
      `"Sampled" has ${name}, which is too little for this passage. Hear it as "effect", which asks for one note that it has.`,
    )
  })

  it('is refused with the lowest and the highest note that it has', () => {
    expect(wrongOf(sampled(58, 59), 'drone')).toContain(
      '"Sampled" has A#3 to B3, which is too little',
    )
  })

  it('is heard as an effect all the same', async () => {
    const { piece } = await read(sampled(61, 61), 'effect')
    expect(piece.form.flatMap(strikesIn).map(({ note }) => note)).toEqual([61, 61])
  })

  it.each<[low: number, high: number, both: string[], told: string[]]>([
    [0, 127, ['A3', 'C4'], []],
    [24, 54, ['A2', 'C3'], [movedIn('C1 to F#3')]],
    // Both go up, so that the second is still the higher one.
    [60, 96, ['A4', 'C5'], [movedIn('C4 to C7')]],
    // Together they would be A-1 and C0, and nobody hears either.
    [0, 22, ['A0', 'C0'], [movedIn('C-1 to A#0')]],
    // It has no A in any octave, and what is nearest is all there is.
    [60, 67, ['C4', 'C4'], ['It has C4 to G4, so C4 is played in place of A.']],
    [
      48,
      55,
      ['G3', 'C3'],
      [movedIn('C3 to G3'), 'It has C3 to G3, so G3 is played in place of A.'],
    ],
    [58, 59, ['A#3', 'B3'], ['It has A#3 to B3, so A#3 and B3 are played in place of A and C.']],
    [61, 61, ['C#4', 'C#4'], ['It has C#4, so C#4 is played in place of A and C.']],
  ])('holds two notes of the chords as an effect, from %i to %i', async (low, high, both, told) => {
    for (const role of ['effect', 'texture'] as const) {
      const { piece, said } = await read(sampled(low, high), role)
      expect(said, role).toEqual(told)
      const held = piece.form.flatMap(strikesIn)
      expect(
        held.map(({ note }) => pitchName(note)),
        role,
      ).toEqual(both)
      // The first is over where the others come in, on the last beat of its bars.
      expect(held.map(({ beat, beats }) => [beat, beats])).toEqual([
        [0, 7],
        [0, 8],
      ])
    }
  })

  it.each<[low: number, high: number, kick: string, other: string, told: string[]]>([
    [36, 60, 'C2', 'C4', []],
    // The same as in a sound with every note, some octaves away, and not where its notes end.
    [70, 74, 'C5', 'C5', [movedIn('A#4 to D5')]],
    // It has no C at all.
    [61, 68, 'C#4', 'C#4', ['It has C#4 to G#4, so C#4 is played in place of C.']],
  ])(
    'strikes one drum of an instrument at a note it has, from %i to %i',
    async (low, high, kick, other, told) => {
      for (const role of [...ONE_DRUM, 'drums'] as const) {
        const { piece, said } = await read(sampled(low, high), role)
        const notes = piece.form.flatMap(strikesIn).map(({ note }) => pitchName(note))
        expect(new Set(notes), role).toEqual(new Set([role === 'kick' ? kick : other]))
        expect(said, role).toEqual(told)
      }
    },
  )

  it('strikes a low note of an instrument for a kick', async () => {
    const [kick, snare] = await Promise.all(
      (['kick', 'snare'] as const).map(async (role) => {
        const [alone] = (await read(sampled(0, 127), role)).piece.form
        return strikesIn(alone)[0].note
      }),
    )
    expect(kick).toBeLessThanOrEqual(snare - 12)
  })
})

// --- Recordings that are struck -----------------------------------------------------------------

describe('one that is struck once', () => {
  const strikes = async (role: Role, candidate = TYPICAL[role]): Promise<number[]> => {
    const [alone] = (await read(candidate, role)).piece.form
    return inBar(alone, 0).map(({ beat }) => beat)
  }

  it('is struck where it stands in a beat', async () => {
    expect((await strikes('kick'))[0]).toBe(0)
    expect(await strikes('snare')).toEqual([1, 3])
    const hats = await strikes('hats')
    expect(hats).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])
    expect((await strikes('percussion')).length).toBeGreaterThan(2)
  })

  it('is struck soft, then plain and hard and quicker, and rests before the others come', async () => {
    for (const role of ONE_DRUM) {
      const [alone] = (await read(TYPICAL[role], role)).piece.form
      const [soft, full] = [0, 1].map((bar) => inBar(alone, bar))
      const levels = (bar: readonly Struck[]): number[] => bar.map(({ velocity }) => velocity)
      expect(Math.max(...levels(soft)), role).toBeLessThan(0.45)
      expect(Math.max(...levels(full)), role).toBeGreaterThan(0.9)
      expect(new Set(levels(full)).size, role).toBeGreaterThan(1)
      const apartIn = (bar: readonly Struck[]): number =>
        Math.min(...bar.slice(1).map(({ beat }, index) => beat - bar[index].beat))
      expect(apartIn(full), role).toBeLessThan(apartIn(soft))
      expect(Math.max(...full.map(({ beat }) => beat)), role).toBeLessThan(7)
    }
  })

  it('ends with the others, on the first beat of the last bar', async () => {
    for (const role of [...ONE_DRUM, 'drums'] as const) {
      const [, together] = (await read(TYPICAL[role], role)).piece.form
      const last = strikesIn(together).filter(({ beat }) => beat >= 4)
      expect(last.length, role).toBeGreaterThan(0)
      expect(new Set(last.map(({ beat }) => beat)), role).toEqual(new Set([4]))
    }
  })

  it('plays its own figure where a beat is asked for, and else the one that is', async () => {
    expect(await strikes('drums', TYPICAL.snare)).toEqual([1, 3])
    expect((await strikes('drums', TYPICAL.kick))[0]).toBe(0)
    expect(await strikes('snare', TYPICAL.kick)).toEqual([1, 3])
  })

  it('sounds at the note it was recorded at, whatever drum it is heard as', async () => {
    const tom = recording('a-tom', { seconds: 0.5, note: 45 }, { role: 'percussion' })
    // Whatever notes it could be played at: none of them is moved.
    for (const range of [undefined, [40, 50]] as const) {
      for (const role of ONE_DRUM) {
        const { piece, said } = await read({ sound: { ...tom, range } }, role)
        const notes = piece.form.flatMap(strikesIn).map(({ note }) => note)
        expect(new Set(notes), role).toEqual(new Set([45]))
        expect(said, role).toEqual([])
      }
    }
  })

  it('plays the rhythm of a tune where it has no note, and says so', async () => {
    const { document, piece, said } = await read(TYPICAL.effect, 'chords')
    const beats = strikesIn(piece.form[0]).map(({ beat }) => beat)
    // One stroke for each chord, and not one for each of its notes.
    expect(new Set(beats).size).toBe(beats.length)
    const [plain] = (await read(TYPICAL.chords, 'chords')).piece.form
    expect(beats).toEqual([...new Set(strikesIn(plain).map(({ beat }) => beat))])
    // What carries the tune is struck with it each time. Nothing is left of that line, so it is not written.
    const { alone } = document.sections as Record<string, { play: JsonObject }>
    expect(alone.play[IT]).toBeTypeOf('string')
    expect(said.join(' ')).toMatch(/no note/)
  })

  it.each(TUNEFUL)('is struck as hard as the tune is where it has no note: %s', async (role) => {
    const levels = async (candidate: Candidate): Promise<(readonly [number, number])[]> => {
      const { its } = heardIn(await read(candidate, role))
      const strokes = [...new Set(its.map(({ beat }) => beat))].sort((a, b) => a - b)
      // The first line is the one that is followed: of what is struck at once, its note is the highest.
      return strokes.map((beat) => {
        const [top] = its.filter((each) => each.beat === beat).sort((a, b) => b.note - a.note)
        return [beat, top.velocity] as const
      })
    }
    expect(await levels(TYPICAL.effect)).toEqual(await levels(sampled(0, 127)))
  })

  it('is struck with each note that comes into a drone where it has none itself', async () => {
    const { piece } = await read(TYPICAL.effect, 'drone')
    const struck = piece.form.map((section) =>
      strikesIn(section).map(({ beat, velocity }) => [beat, Math.round(127 * velocity)]),
    )
    expect(struck).toEqual([
      [
        [0, 62],
        [2, 80],
        [4, 100],
      ],
      [[0, 86]],
    ])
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

  it.each([0.3, 1.7, 2.1, 3.5, 4.7, 4.8, 6.2, 7.4])(
    'is over when the others come in, and is struck again with them, at %d s',
    async (seconds) => {
      const { piece, said } = await read({ sound: recording('lib:thud', { seconds }) }, 'effect')
      const [alone, together] = piece.form
      const beatSec = 60 / alone.tempo[0]
      // They come in a beat before their bar.
      expect((alone.bars * alone.beatsPerBar - 1) * beatSec).toBeGreaterThanOrEqual(seconds)
      expect(strikesIn(together).map(({ beat }) => beat)).toEqual([0])
      expect(said).toEqual([])
    },
  )

  it.each([7.6, 30])(
    'goes on under the others where it is a long one, and is not begun again: %d s',
    async (seconds) => {
      const { piece } = await read({ sound: recording('lib:long', { seconds }) }, 'texture')
      const [alone, together] = piece.form
      expect(strikesIn(alone).map(({ beat }) => beat)).toEqual([0])
      expect(strikesIn(together)).toEqual([])
      const aloneSec = (alone.bars * alone.beatsPerBar * 60) / alone.tempo[0]
      expect(aloneSec).toBeLessThan(6)
    },
  )

  const bed = (seconds: number): Candidate => ({
    sound: recording('lib:rain', { seconds, loop: 'bed' }, { role: 'texture' }),
  })

  it('goes on from the one into the other where it has no end', async () => {
    const { piece } = await read(bed(12), 'texture')
    for (const { lines } of piece.form) {
      expect(lines.get(IT)).toEqual([expect.objectContaining({ kind: 'hold' })])
    }
  })

  // Four bars at 88 beats per minute are 10.91 s.
  it.each<[seconds: number, said: string[]]>([
    // It is heard to its end, however it is rounded.
    [10.8, []],
    [11.3, []],
    [11.6, ['Only the first 11 of its 12 s are heard.']],
    [180, ['Only the first 11 of its 180 s are heard.']],
  ])('says how much of a long one is heard, where that is not all: %d s', async (seconds, told) => {
    const once = { sound: recording('lib:long', { seconds }) }
    for (const candidate of [once, bed(seconds)]) {
      expect((await read(candidate, 'texture')).said).toEqual(told)
    }
  })
})

describe('an instrument that is heard as an effect', () => {
  it.each(['effect', 'texture'] as const)('holds one note, and one more as %s', async (role) => {
    const { piece } = await read(ofBank('outdoors'), role)
    const heard = piece.form.map((section) => {
      const notes = strikesIn(section)
      expect(notes).toHaveLength(1)
      expect(notes[0].beats).toBeGreaterThanOrEqual(1.5 * section.beatsPerBar)
      return notes[0].note
    })
    expect(new Set(heard).size).toBe(2)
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

  const kitWith = (drums: Readonly<Record<string, number>>): Candidate => ({
    sound: { ...ofBank('drum-kit').sound, id: 'lib:kit', name: 'Kit', drums },
  })

  it('takes what is nearest to a drum before anything else', async () => {
    const candidate = kitWith({ bell: 40, clap: 41, 'low tom': 42, ride: 43 })
    const { piece, said } = await read(candidate, 'drums')
    expect(drumsIn(piece.form[0], candidate.sound)).toEqual(new Set(['clap', 'low tom', 'ride']))
    expect(said).toEqual([
      'It has no kick, snare or hats: "low tom", "clap" and "ride" play instead.',
    ])
  })

  it.each<[drums: string[], played: string[], said: string]>([
    [['kick', 'snare'], ['kick', 'snare'], 'It has no hats.'],
    [['kick', 'snare', 'ride'], ['kick', 'snare', 'ride'], 'It has no hats: "ride" plays instead.'],
    // One that plays already is not played for another as well.
    [['kick', 'click'], ['click', 'kick'], 'It has no snare or hats: "click" plays instead.'],
  ])('has as many rows as it has drums: %j', async (drums, played, told) => {
    const candidate = kitWith(Object.fromEntries(drums.map((drum, index) => [drum, 36 + index])))
    const { piece, said } = await read(candidate, 'drums')
    expect([...drumsIn(piece.form[0], candidate.sound)].sort()).toEqual([...played].sort())
    expect(said).toEqual([told])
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

  it.each<[beats: number, perBar: number, inFile?: number]>([
    // Four bars and eight of three beats, which would be three bars and six of four.
    [12, 3],
    [24, 3],
    // Four of five, and not five of four.
    [20, 5],
    // Where its file says how many a bar has, that comes first, as long as a bar can be.
    [12, 4, 4],
    [18, 9, 9],
    [24, 12, 12],
    [32, 16, 16],
    // It is wrong of a loop in which that makes no whole bars.
    [8, 4, 3],
    // So it is where a piece can have no such bar: 24/4 and 1/16, and 17/32, which is no whole sixteenths.
    [24, 3, 24],
    [8, 4, 0.25],
    [17, 4, 2.125],
  ])('of %i beats is over at the end of a bar of %i', async (beats, perBar, inFile) => {
    const candidate = { ...loopOf(120, beats, { key: null }), beatsPerBar: inFile }
    const { piece, seconds, said } = await read(candidate, 'drums')
    expect(piece.form[0].beatsPerBar).toBe(perBar)
    const [heard, all] = [(seconds * 2) / perBar, beats / perBar]
    expect(heard).toBeCloseTo(Math.round(heard), 6)
    expect(said).toEqual(
      heard < all ? [`Only the first ${Math.round(heard)} of its ${all} bars are heard.`] : [],
    )
  })

  it.each<[meter: string, perBar: number, bars: number, heard: number]>([
    ['12/8', 6, 8, 2],
    ['12/8', 6, 6, 2],
    ['9/8', 4.5, 4, 4],
    ['9/8', 4.5, 2, 4],
    ['7/8', 3.5, 8, 4],
    ['5/8', 2.5, 8, 8],
    ['2/4', 2, 16, 8],
    ['7/16', 1.75, 4, 8],
  ])('in %s has bars of %d beats: %i bars are heard for %i', async (_, perBar, bars, heard) => {
    const candidate = { ...loopOf(120, bars * perBar, { key: null }), beatsPerBar: perBar }
    // As it is, and where others come in at the half of it.
    for (const fit of [{}, { tempo: 120 }]) {
      const { piece, said } = await read(candidate, 'drums', fit)
      expect(piece.form.map(({ beatsPerBar }) => beatsPerBar)).toEqual(piece.form.map(() => perBar))
      expect(piece.form.reduce((sum, half) => sum + half.bars, 0)).toBe(heard)
      expect(said).toEqual(
        heard < bars ? [`Only the first ${heard} of its ${bars} bars are heard.`] : [],
      )
    }
  })

  it('of which only its beats are known is played at the tempo they give', async () => {
    const loop = { seconds: 4, beats: 4, hits: true }
    const { piece } = await read({ sound: recording('lib:four', { seconds: 4, loop }) }, 'drums')
    expect(piece.form[0].tempo[0]).toBeCloseTo(60, 6)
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
    // However long it is, it is counted at a tempo that is one.
    const long = {
      sound: recording('lib:long', { seconds: 30, loop: { seconds: 30, hits: true } }),
    }
    const [slow] = (await read(long, 'texture')).piece.form
    expect(slow.tempo[0]).toBeGreaterThan(70)
    expect(slow.tempo[0]).toBeLessThan(160)
  })

  it('whose file is a little longer than its beats is as long as its file', async () => {
    const seconds = 4.06
    const loop = { seconds, tempo: 120, beats: 8, hits: true, key: null }
    const { piece, issues } = await read(
      { sound: recording('lib:late', { seconds, loop }) },
      'hats',
    )
    expect(piece.form[0].tempo[0]).toBeCloseTo((8 * 60) / seconds, 6)
    expect(issues).toEqual([])
  })

  it('that rings on after its last beat is heard up to that beat, and that is said', async () => {
    const candidate = loopOf(120, 8, { key: null, tail: 0.6 })
    const { piece, said } = await read(candidate, 'drums')
    expect(piece.form[0].lines.get(IT)).toEqual([
      expect.objectContaining({ kind: 'cut', speed: 1 }),
    ])
    expect(piece.form[0].tempo[0]).toBeCloseTo(120, 6)
    expect(said).toEqual(['What rings on after its last beat is left out.'])
    // Of one that is not heard to its end nobody misses that.
    const long = await read(loopOf(120, 64, { key: null, tail: 0.6 }), 'drums')
    expect(long.said).toEqual(['Only the first 4 of its 16 bars are heard.'])
  })

  it('that rings on goes on in its second half where the first has left it', async () => {
    const candidate = loopOf(120, 16, { key: null, tail: 0.6 })
    const { piece } = await read(candidate, 'drums', { tempo: 120 })
    const places = piece.form.map(({ lines }) =>
      (lines.get(IT) ?? []).flatMap((line) =>
        line.kind === 'cut' ? line.pieces.map(({ from, to }) => [from, to]) : [],
      ),
    )
    expect(places).toEqual([[[0, 8]], [[8, 16]]])
  })

  it('that rings on is cut at the end of its bars where they are no whole beats too', async () => {
    const candidate = { ...loopOf(60, 9, { key: null, tail: 0.6 }), beatsPerBar: 4.5 }
    const { piece } = await read(candidate, 'drums', { tempo: 60 })
    const places = piece.form.map(({ lines }) =>
      (lines.get(IT) ?? []).flatMap((line) =>
        line.kind === 'cut' ? line.pieces.map(({ from, to }) => [from, to]) : [],
      ),
    )
    expect(places).toEqual([[[0, 4.5]], [[4.5, 9]]])
  })

  it('says how much of a long one is heard, and nothing of one that is heard whole', async () => {
    const { said, seconds } = await read(loopOf(120, 64, { key: null }), 'drums')
    expect(seconds).toBeLessThan(11.5)
    expect(said).toEqual(['Only the first 4 of its 16 bars are heard.'])
    // Fitted to a tempo it is heard for as long, half of that with something under it.
    const fitted = await read(loopOf(120, 64, { key: null }), 'drums', { tempo: 120 })
    expect(fitted.said).toEqual(said)
    expect((await read(loopOf(120, 16, { key: null }), 'drums')).said).toEqual([])
  })

  it.each([90, 140])('at %i BPM is fitted to a tempo that is given', async (bpm) => {
    const { piece, issues, seconds } = await read(loopOf(bpm, 8, { key: null }), 'drums', {
      tempo: 120,
    })
    expect(seconds).toBeGreaterThan(5)
    expect(seconds).toBeLessThan(11.5)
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
    // Whoever tries a sound is told what was done to that, and nothing of what is under it.
    expect(issues.filter((issue) => !/^sections\.\w+\.play\.it\b/.test(issue))).toEqual([])
    expect(piece.key).toMatchObject({ root: 0 })
    const [, together] = piece.form
    expect(underIn(together).sort()).toEqual(['bass', 'drums'])
    expect(together.chords.map(({ chord }) => chord?.root)).toEqual(together.chords.map(() => 0))
    // Heard as a bass it has the piano under it, and no other bass.
    const low = await read({ sound: inA }, 'bass', { tempo: 120 })
    expect(underIn(low.piece.form[1]).sort()).toEqual(['chords', 'drums'])

    // With no key for it nothing is said to be in tune with it.
    const nobodyKnows = recording('lib:any', { seconds, loop }, { role: 'chords' })
    const other = await read({ sound: nobodyKnows }, 'chords', { tempo: 120 })
    expect(underIn(other.piece.form[1])).toEqual(['drums'])
  })

  it.each<[what: string, candidate: Candidate, as: Role, under: string[]]>([
    ['as drums, whatever its key is', loopOf(120, 8), 'drums', ['bass', 'chords']],
    ['as a texture', loopOf(120, 8, { key: null }), 'texture', ['bass', 'chords']],
    // Nothing is under it that has its place in the mix.
    ['as a bass', loopOf(120, 8, { key: null }), 'bass', ['chords']],
    ['as chords', loopOf(120, 8, { key: null }), 'chords', ['bass']],
  ])('that is a beat has notes under it and no beat, heard %s', async (_, its, as, under) => {
    const { piece } = await read(its, as, { tempo: 120 })
    const [, together] = piece.form
    expect(underIn(together).sort()).toEqual(under)
    // The first chord of the key and its fourth in turn, which is F major where none is given.
    expect(together.chords.map(({ chord }) => chord?.symbol)).toEqual(['F', 'Bb'])
  })

  it.each([
    [8, 4, [0, 2]],
    [6, 3, [0]],
    [12, 3, [0]],
  ])('of notes, %i beats long, has a beat with as many to a bar', async (beats, perBar, kicks) => {
    const loop = { seconds: beats / 2, tempo: 120, beats, hits: false }
    const notes = recording('lib:notes', { seconds: loop.seconds, loop }, { role: 'chords' })
    const [, together] = (await read({ sound: notes }, 'chords', { tempo: 120 })).piece.form
    expect(together.beatsPerBar).toBe(perBar)
    const { drums = {} } = ofBank('drum-kit').sound
    const struck = (together.lines.get('drums') ?? []).flatMap((line) =>
      line.kind === 'notes' ? line.notes : [],
    )
    const low = struck.filter(({ note, beat }) => note === drums.kick && beat < perBar)
    expect(low.map(({ beat }) => beat)).toEqual(kicks)
  })

  it('of notes in nine eighths has a beat that begins anew with each of those bars', async () => {
    const loop = { seconds: 9, tempo: 120, beats: 18, hits: false }
    const notes = recording('lib:notes', { seconds: loop.seconds, loop }, { role: 'chords' })
    const { piece, issues } = await read({ sound: notes, beatsPerBar: 4.5 }, 'chords', {
      tempo: 120,
    })
    const { drums = {} } = ofBank('drum-kit').sound
    const struck = (piece.form[1].lines.get('drums') ?? []).flatMap((line) =>
      line.kind === 'notes' ? line.notes : [],
    )
    const low = struck.filter(({ note }) => note === drums.kick)
    expect(low.map(({ beat }) => beat)).toEqual([0, 2, 4.5, 6.5])
    // Nothing is left out of a bar of it, and nothing filled in.
    expect(issues).toEqual([])
  })

  it.each([60, 40])('of %i BPM has both chords in the one bar of each half', async (bpm) => {
    const slow = loopOf(bpm, 8, { key: null })
    const { piece, issues } = await read(slow, 'drums', { key: 'D minor' })
    expect(piece.form.map(({ bars }) => bars)).toEqual([1, 1])
    const [, { chords }] = piece.form
    expect(chords.map(({ chord, beat }) => [chord?.symbol, beat])).toEqual([
      ['Dm', 0],
      ['Gm', 2],
    ])
    expect(issues).toEqual([])
  })

  it('of notes keeps to the first chord of its key where a half has one bar as well', async () => {
    const loop = { seconds: 8, tempo: 60, beats: 8, hits: false }
    const inA = recording(
      'lib:in-a',
      { seconds: loop.seconds, loop: { ...loop, key: { root: 9, mode: 'minor' } } },
      { role: 'chords' },
    )
    const { piece } = await read({ sound: inA }, 'chords', { tempo: 60 })
    expect(piece.form.map(({ bars }) => bars)).toEqual([1, 1])
    expect(piece.form[1].chords.map(({ chord }) => chord?.symbol)).toEqual(['Am'])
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
      new RegExp(`does not go round: it lasts ${seconds} s.*20.*300.*so leave it out\\.$`),
    )
  })

  it.each([0, 0.6])('that cannot be brought to a tempo is refused with those it can', (tail) => {
    // Also where it rings on after its last beat: that is left out, and is in the way of nothing.
    const wrong = wrongOf(loopOf(60, 8, { key: null, tail }), 'drums', { tempo: 90 })
    expect(wrong).toMatch(
      /does not go round: read as 8 beats at 60 BPM.*from 68 to 112 BPM would fit/,
    )
    expect(wrong).toMatch(/Leave out "tempo"/)
  })
})

describe('who plays along with the sounds that are tried', () => {
  const pieceOf = async (its: Candidate, as: Role, fit?: FitTo): Promise<Piece> =>
    (await read(its, as, fit)).piece
  const ofNotes = (id: string, tempo: number, root?: number): Candidate => {
    const loop = { seconds: 480 / tempo, tempo, beats: 8, hits: false }
    const key = root === undefined ? {} : ({ key: { root, mode: 'minor' } } as const)
    return { sound: recording(id, { seconds: loop.seconds, loop: { ...loop, ...key } }) }
  }

  it.each<[who: string, roles: readonly Role[]]>([
    ['the bass and the drums', ['chords', 'pad', 'drone']],
    ['the bass and the organ', ['pluck', 'bell']],
    ['the piano and the drums', ['bass']],
    [
      'the bass and the piano',
      ['lead', 'voice', 'drums', 'kick', 'snare', 'hats', 'percussion', 'texture'],
    ],
  ])(
    'is %s, from the middle on, for each that is heard as one of these: %s',
    async (who, roles) => {
      for (const role of roles) {
        const piece = await pieceOf(TYPICAL[role], role)
        expect(alongSaid([piece, piece]), role).toEqual([
          `From the middle of each place ${who} play along, the same each time.`,
        ])
      }
    },
  )

  it('comes later in what is over sooner than the two bars it is heard with them', async () => {
    const [short, long] = await Promise.all(
      [0.8, 4.7].map((seconds) =>
        pieceOf({ sound: recording(`lib:${seconds}`, { seconds }) }, 'effect'),
      ),
    )
    const later = 'Later in each place the bass and the piano play along, the same each time.'
    expect(alongSaid([short, short])).toEqual([later])
    // What is alone for two bars has them from its middle on, and what is said has to be true of both.
    expect(alongSaid([long, long])[0]).toMatch(/^From the middle of each place /)
    expect(alongSaid([short, long])).toEqual([later])
  })

  it('is said of one sound as of one', async () => {
    const piece = await pieceOf(TYPICAL.pad, 'pad')
    expect(alongSaid([piece])).toEqual([
      'From the middle of its place the bass and the drums play along.',
    ])
  })

  it('is nobody where a loop is heard as it is, which is said of no other', async () => {
    const beat = loopOf(120, 8, { key: null })
    const asItIs = await pieceOf(beat, 'percussion')
    const struck = await pieceOf(TYPICAL.percussion, 'percussion')
    expect(alongSaid([asItIs, asItIs])).toEqual([])
    expect(alongSaid([struck, asItIs, struck])).toEqual([
      'From the middle of numbers 1 and 3 the bass and the piano play along, the same each time.',
    ])
  })

  it('is told apart for loops that are fitted and have others under them', async () => {
    const fit = { tempo: 120, key: 'A minor' }
    const beat = await pieceOf(loopOf(120, 8, { key: null }), 'chords', fit)
    const notes = await pieceOf(ofNotes('lib:notes', 120), 'chords', { tempo: 120 })
    const low = await pieceOf(loopOf(120, 8, { key: null }), 'bass', fit)
    expect(alongSaid([notes, beat, notes])).toEqual([
      'From the middle of numbers 1 and 3 the drums play along, the same each time.',
      'From the middle of number 2 the bass plays along.',
    ])
    expect(alongSaid([low])).toEqual(['From the middle of its place the piano plays along.'])
  })

  it('is not the same each time where each loop has its own key or its own pace', async () => {
    const [inA, inD] = [9, 2].map((root) => ofNotes(`lib:${root}`, 120, root))
    const slow = ofNotes('lib:slow', 96, 9)
    const said = 'From the middle of each place the bass and the drums play along'
    const toTempo = await Promise.all([inA, inD].map((its) => pieceOf(its, 'pad', { tempo: 120 })))
    expect(alongSaid(toTempo)).toEqual([`${said}.`])
    const toKey = await Promise.all(
      [inA, slow].map((its) => pieceOf(its, 'pad', { key: 'A minor' })),
    )
    expect(alongSaid(toKey)).toEqual([`${said}.`])
    const toBoth = await Promise.all(
      [inA, inD, slow].map((its) => pieceOf(its, 'pad', { tempo: 110, key: 'B minor' })),
    )
    expect(alongSaid(toBoth)).toEqual([`${said}, the same each time.`])
  })
})

describe('who plays along where some of them were rejected', () => {
  const rows = tablesOn(fileText('docs/report.md')).get('table: in their place')?.rows ?? []
  /** Who plays along, each with the one that takes its place, as the page has them. */
  const FOUR = rows.map(([usual, other]) => [codeIn(usual)[0], codeIn(other)[0]] as const)
  const [USUAL, OTHERS] = [0, 1].map((which) => FOUR.map((its) => its[which]))

  /** What answers for these: an instrument with all of its presets, or one of those alone. */
  const without =
    (...names: readonly string[]): IsOut =>
    ({ id, preset }) =>
      names.includes(id) || names.includes(`${id}: ${preset}`)
  const instrumentOf = (name: string): string => name.split(': ')[0]

  interface Under {
    readonly sound: string
    readonly preset?: string
    readonly level: number
  }
  const calledIn = ({ sound, preset }: Under): string =>
    preset === undefined ? sound : `${sound}: ${preset}`
  /** What each of the others is, by the part that it plays. */
  const underOf = ({ document }: Read): Map<string, Under> =>
    new Map(
      Object.entries(partsOf(document)).flatMap(([name, part]) =>
        name === IT ? [] : [[name, part as unknown as Under] as const],
      ),
    )
  /** A passage in which another plays the part of this name, at this level, or nobody does. */
  function played(
    { document }: Read,
    name: string,
    by?: { readonly name: string; readonly level: number },
  ): JsonObject {
    const { [name]: part, ...parts } = partsOf(document)
    const [sound, preset] = by?.name.split(': ') ?? []
    const { together, ...sections } = document.sections as Record<string, JsonObject>
    const { [name]: line, ...play } = together.play as JsonObject
    const its = { ...(part as JsonObject), sound, ...(preset && { preset }) }
    return {
      ...document,
      parts: { ...parts, ...(by && { [name]: { ...its, level: by.level } }) },
      sections: {
        ...sections,
        together: { ...together, play: { ...play, ...(by && { [name]: line }) } },
      },
    }
  }

  const LONG: Candidate = { sound: recording('lib:long', { seconds: 9 }) }
  const beat = loopOf(120, 8, { key: null })
  const loop = { seconds: 4, tempo: 120, beats: 8, hits: false }
  const notes: Candidate = { sound: recording('lib:notes', { seconds: 4, loop }) }
  const HEARD: readonly [what: string, candidate: Candidate, as: Role, fit?: FitTo][] = [
    ...ROLES.map((role): [string, Candidate, Role] => [
      `something heard as ${role}`,
      TYPICAL[role],
      role,
    ]),
    ['a recording that goes on under the others', LONG, 'effect'],
    ['a beat that is fitted', beat, 'texture', { tempo: 120 }],
    ['a loop of notes that is fitted', notes, 'chords', { tempo: 110, key: 'A minor' }],
  ]

  it('has another for each of the four that do', () => {
    expect(FOUR).toHaveLength(4)
    expect(new Set([...USUAL, ...OTHERS].map(instrumentOf)).size).toBe(8)
  })

  it.each(HEARD)(
    'is another in the same place, with the same notes, under %s',
    async (_, candidate, as, fit) => {
      const usual = await read(candidate, as, fit)
      expect(usual.instead).toEqual({})
      expect(underOf(usual).size).toBeGreaterThan(0)
      for (const [name, part] of underOf(usual)) {
        const called = calledIn(part)
        const by = OTHERS[USUAL.indexOf(called)]
        // The instrument with all of its presets, and the one preset of it that is heard.
        for (const out of [called, instrumentOf(called)]) {
          const other = await read(candidate, as, fit, without(out))
          const level = underOf(other).get(name)?.level ?? NaN
          expect(level).toBeLessThanOrEqual(part.level)
          expect(other.document).toEqual(played(usual, name, { name: by, level }))
          expect(other.instead).toEqual({ [name]: by })
          expect(other.issues).toEqual(usual.issues)
        }
      }
    },
  )

  it.each(HEARD)(
    'is nobody in that place where that one is out too, under %s',
    async (_, candidate, as, fit) => {
      const usual = await read(candidate, as, fit)
      for (const [name, part] of underOf(usual)) {
        const called = calledIn(part)
        const isOut = without(called, OTHERS[USUAL.indexOf(called)])
        const other = await read(candidate, as, fit, isOut)
        // The other one goes on as it was, and is no louder for that.
        expect(other.document).toEqual(played(usual, name))
        expect(other.instead).toEqual({ [name]: null })
        expect(other.issues).toEqual(usual.issues)
        expect(other.seconds).toBe(usual.seconds)
      }
    },
  )

  it.each(HEARD)(
    'is nobody at all where all of them are out, under %s',
    async (_, candidate, as, fit) => {
      const usual = await read(candidate, as, fit)
      const other = await read(candidate, as, fit, () => true)
      expect([...underOf(other).keys()]).toEqual([])
      expect(other.issues).toEqual(usual.issues)
      expect(other.seconds).toBe(usual.seconds)
      expect(alongSaid([other.piece], other.instead)).toEqual([])
    },
  )

  /** How much of the loudness of the one that is tried is left beside the others, as a report measures it. */
  async function leftOf(passage: Read): Promise<number> {
    const its = await rendered(passage)
    const { places, masking } = heardPiece(its, passage.document, measureSound(its))
    const [{ from, to }] = places.slice(-1)
    return masking.heard([its.parts.findIndex(({ part }) => part.name === IT)], [{ from, to }])
      .share
  }

  // Of all that was tried with each of the four, what it covers most beside the first one.
  it.each<[name: string, tried: string, as: Role]>([
    ['bass', 'drum-kit', 'kick'],
    ['chords', 'string-bass', 'bass'],
    ['pad', 'harp', 'pluck'],
    ['drums', 'string-bass', 'bass'],
  ])('is another %s that covers no more of what is tried: %s as %s', async (name, tried, as) => {
    const usual = await read(ofBank(tried), as)
    const part = underOf(usual).get(name)
    if (!part) throw new Error(`no ${name} is under ${as}`)
    const other = await read(ofBank(tried), as, undefined, without(calledIn(part)))
    expect(Object.keys(other.instead)).toEqual([name])
    // To half a hundredth of its loudness.
    expect(await leftOf(other)).toBeGreaterThan((await leftOf(usual)) - 0.005)
  })

  it('is told of them once, with whom they stand in for', async () => {
    const out = without(...USUAL)
    const [low, lead] = [
      await read(TYPICAL.bass, 'bass', undefined, out),
      await read(TYPICAL.lead, 'lead', undefined, out),
    ]
    const [bass, piano, , drums] = FOUR
    expect(alongSaid([low.piece, low.piece], low.instead)).toEqual([
      'From the middle of each place the piano and the drums play along, the same each time.',
      `The piano is "${piano[1]}" here, since "${piano[0]}" was rejected.`,
      `The drums are "${drums[1]}" here, since "${drums[0]}" was rejected.`,
    ])
    expect(alongSaid([lead.piece], lead.instead)).toEqual([
      'From the middle of its place the bass and the piano play along.',
      `The bass is "${bass[1]}" here, since "${bass[0]}" was rejected.`,
      `The piano is "${piano[1]}" here, since "${piano[0]}" was rejected.`,
    ])
    // Nobody stands in for the piano here, and nobody has to be told of it.
    const alone = await read(TYPICAL.lead, 'lead', undefined, without(...piano))
    expect(alongSaid([alone.piece], alone.instead)).toEqual([
      'From the middle of its place the bass plays along.',
    ])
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
    [
      '"it" plays the notes of "chords", so nobody can tell "it" from "chords"',
      'It plays the notes of the piano, so nobody can tell it from the piano.',
    ],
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
