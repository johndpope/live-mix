import { describe, expect, it } from 'vitest'

import { detectOnsets } from '../../core/analysis/onsets'
import { seededRandom } from '../../core/clips/chance'
import { type PatchDevice } from '../../core/devices/patch'
import { compileFromDisk, fft } from '../../dsp/__tests__/render-support'
import { type PhraseNote, renderPatch } from '../../dsp/patch-render'
import { beatsTake, fitLoop, type FitPlan, type LoopFacts, planFit, semitonesBetween } from '../fit'
import { type PieceKey, type SoundKey } from '../types'

// --- What a loop is and what is asked of it ---------------------------------------------

const major = (root: number): SoundKey => ({ root, mode: 'major' })
const minor = (root: number): SoundKey => ({ root, mode: 'minor' })
const C = 0
const D = 2
const E_FLAT = 3
const F_SHARP = 6
const G = 7
const A = 9

type Asked = Parameters<typeof planFit>[1]

function planned(loop: LoopFacts, to: Asked): FitPlan {
  const plan = planFit(loop, to)
  if ('refused' in plan) throw new Error(`refused: ${plan.refused}`)
  return plan
}

function refused(loop: LoopFacts, to: Asked): string {
  const plan = planFit(loop, to)
  if ('refused' in plan) return plan.refused
  throw new Error(`taken: ${plan.said}`)
}

/** A loop of so many beats at a tempo, with the tempo it is said to have. */
const loopOf = (beats: number, bpm: number, said: Partial<LoopFacts> = {}): LoopFacts => ({
  seconds: (beats * 60) / bpm,
  hits: true,
  ...said,
})

describe('how far a key is from another', () => {
  it('goes the shortest way, up or down', () => {
    expect(semitonesBetween(major(C), major(D))).toBe(2)
    expect(semitonesBetween(major(D), major(C))).toBe(-2)
    expect(semitonesBetween(major(C), major(A))).toBe(-3)
    expect(Math.abs(semitonesBetween(major(C), major(F_SHARP)))).toBe(6)
  })

  it('takes a key and its relative for the same notes', () => {
    expect(semitonesBetween(minor(A), major(C))).toBe(0)
    expect(semitonesBetween(major(C), minor(A))).toBe(0)
    expect(semitonesBetween(minor(A), major(G))).toBe(-5)
  })

  it('goes to the notes of a parallel key, which are others', () => {
    // C minor has the notes of E flat major.
    expect(semitonesBetween(major(C), minor(C))).toBe(3)
    expect(semitonesBetween(major(C), major(E_FLAT))).toBe(3)
    expect(semitonesBetween(minor(C), major(C))).toBe(-3)
  })

  it('never goes further than six, whatever the two keys', () => {
    const keys = Array.from({ length: 12 }, (_, root) => [major(root), minor(root)]).flat()
    for (const from of keys) {
      for (const to of keys) {
        const way = semitonesBetween(from, to)
        expect(Math.abs(way)).toBeLessThanOrEqual(6)
        // Moved that far, the notes of the one are the notes of the other.
        const notes = (key: SoundKey) => (key.mode === 'minor' ? key.root + 3 : key.root)
        expect((((notes(from) + way - notes(to)) % 12) + 12) % 12).toBe(0)
      }
    }
  })
})

describe('the count of beats a loop holds', () => {
  it('is the one it was given, and the new length over the old is its tempo over the piece’s', () => {
    const plan = planned(loopOf(8, 120, { beats: 8 }), { bpm: 100 })
    expect(plan.beats).toBe(8)
    expect(plan.ratio).toBeCloseTo(1.2, 10)
    expect(plan.how).toBe('cut')
    // Its tempo would make it six beats at 90, and is not asked.
    expect(planned(loopOf(8, 120, { beats: 8, tempo: 90 }), { bpm: 100 }).beats).toBe(8)
  })

  it('is settled by the piece where a tempo was read at half or double', () => {
    // Four beats at 60 are eight at 120, and eight at 174 are four at 87.
    const half = planned(loopOf(4, 60, { tempo: 60 }), { bpm: 118 })
    expect(half.beats).toBe(8)
    expect(half.ratio).toBeCloseTo(120 / 118, 10)
    const double = planned(loopOf(8, 174, { tempo: 174 }), { bpm: 88 })
    expect(double.beats).toBe(4)
    expect(double.ratio).toBeCloseTo(87 / 88, 10)
    // The same where the count was given and not the tempo.
    expect(planned(loopOf(8, 174, { beats: 8 }), { bpm: 88 }).beats).toBe(4)
  })

  it('can be twelve, and is doubled where a bar of three was read at half', () => {
    const three = planned(loopOf(12, 90, { tempo: 90 }), { bpm: 96 })
    expect(three.beats).toBe(12)
    expect(three.ratio).toBeCloseTo(90 / 96, 10)
    // Three beats at 120, read at 60: one and a half of them.
    expect(planned(loopOf(3, 120, { tempo: 60 }), { bpm: 120 }).beats).toBe(3)
  })

  it('is never a half: three beats at 120 do not become one and a half at 60', () => {
    expect(refused(loopOf(3, 120, { beats: 3 }), { bpm: 60 })).toContain('120 BPM')
  })

  it('takes a tempo that is a little off for the whole count it makes nearly', () => {
    // Eight beats of a loop at 118 that somebody called 120: 8.14 beats.
    const plan = planned(loopOf(8, 118, { tempo: 120 }), { bpm: 110 })
    expect(plan.beats).toBe(8)
    expect(plan.ratio).toBeCloseTo(118 / 110, 10)
  })

  it('is refused where the length is no whole number of beats, with what would be one', () => {
    const why = refused({ seconds: 2.2, tempo: 120, hits: true }, { bpm: 120 })
    expect(why).toContain('2.2 s')
    expect(why).toContain('120 BPM')
    expect(why).toContain('4.4 beats')
    expect(why).toContain('whole number of beats')
    expect(refused({ seconds: 2, beats: 4.5, hits: true }, { bpm: 135 })).toContain('4.5 beats')
  })

  it('is refused where the loop rings on after its last beat, and would be squeezed with its tail', () => {
    // Sixteen beats at 120 are eight seconds. Taken for all of 8.7 they would be at 110.
    const ringing = { seconds: 8.7, beats: 16, tempo: 120, hits: true }
    expect(refused(ringing, { bpm: 120 })).toBe(
      'it is 8.7 s long, 8 s for its 16 beats at 120 BPM and a tail after that, so it does not go ' +
        'round; cut to 8 s it would',
    )
    expect(planned({ ...ringing, seconds: 8 }, { bpm: 120 }).how).toBe('as it is')
    // Twice as long as its beats take is no tail but a tempo read at double: four beats at 87.
    expect(planned(loopOf(4, 87, { beats: 4, tempo: 174 }), { bpm: 88 }).beats).toBe(4)
  })

  it('takes so many seconds of it: all of them, but for a tail after its last beat', () => {
    expect(beatsTake({ seconds: 8.7, beats: 16, tempo: 120, hits: true })).toBe(8)
    expect(beatsTake({ seconds: 7.98, beats: 16, tempo: 120, hits: true })).toBe(7.98)
    // A hair longer than its beats is a tempo that is a little off, and twice as long one read at double.
    expect(beatsTake({ seconds: 8.1, beats: 16, tempo: 120, hits: true })).toBe(8.1)
    expect(beatsTake({ seconds: 16, beats: 16, tempo: 120, hits: true })).toBe(16)
    expect(beatsTake({ seconds: 8.7, tempo: 120, hits: true })).toBe(8.7)
  })

  it('is the nearest to the piece where nothing says the tempo, and that is said', () => {
    // 4.1 s: as 8 beats 117 BPM, as 6 beats 88, as 12 beats 176.
    const plan = planned({ seconds: 4.1, hits: true }, { bpm: 120 })
    expect(plan.beats).toBe(8)
    expect(plan.said).toMatch(/nothing says/)
    expect(plan.said).toContain('8 beats')
    expect(plan.said).toContain('117.1')
    expect(planned({ seconds: 4.1, hits: true }, { bpm: 90 }).beats).toBe(6)
    expect(planned({ seconds: 0.5, hits: true }, { bpm: 120 }).beats).toBe(1)
    expect(planned({ seconds: 32, hits: true }, { bpm: 120 }).beats).toBe(64)
    // A fifth of a second is one beat of 300, and nothing else.
    expect(refused({ seconds: 0.2, hits: true }, { bpm: 96 })).toContain('300 BPM')
  })

  it('is one that loops seldom have where none of the others can be brought to the piece', () => {
    const beatsIn = (seconds: number) => planned({ seconds, hits: false }, { bpm: 120 }).beats
    // As 32 beats it would be at 80 BPM and as 64 at 160, and it is 48 to the frame.
    expect(planned({ seconds: 24, hits: true }, { bpm: 120 })).toMatchObject({
      ...{ beats: 48, how: 'as it is' },
      said: 'nothing says its tempo; as 48 beats it is at 120 BPM, the nearest to the piece, and is played as it is',
    })
    expect([21.5, 25, 43, 60, 90, 150].map(beatsIn)).toEqual([48, 48, 96, 128, 192, 256])
    // One that a likely count brings there has that one, though another of these is nearer.
    expect([20.5, 27, 41].map(beatsIn)).toEqual([32, 64, 64])
  })
})

describe('what is done to a loop', () => {
  it('is nothing within half a percent of its own tempo', () => {
    for (const bpm of [120, 120.5, 119.5]) {
      const plan = planned(loopOf(8, 120, { beats: 8 }), { bpm })
      expect(plan.how, String(bpm)).toBe('as it is')
      expect(plan.semitones).toBe(0)
    }
    expect(planned(loopOf(8, 120, { beats: 8 }), { bpm: 119 }).how).toBe('cut')
  })

  it('is cutting with hits and stretching without', () => {
    expect(planned(loopOf(8, 120, { beats: 8, hits: true }), { bpm: 110 }).how).toBe('cut')
    expect(planned(loopOf(8, 120, { beats: 8, hits: false }), { bpm: 110 }).how).toBe('stretched')
  })

  it('moves a sustained loop to the piece’s key, at its own tempo too', () => {
    const pad = loopOf(8, 120, { beats: 8, hits: false, key: minor(A) })
    const plan = planned(pad, { bpm: 120, key: minor(C) })
    expect(plan.how).toBe('stretched')
    expect(plan.semitones).toBe(3)
    expect(plan.ratio).toBeCloseTo(1, 10)
    expect(plan.said).toContain('A minor')
    expect(plan.said).toContain('C minor')
    // The relative key has the same notes.
    expect(planned(pad, { bpm: 120, key: major(C) }).how).toBe('as it is')
  })

  it('leaves the pitch where it is when either key is not known, and says which', () => {
    for (const hits of [true, false]) {
      const loop = loopOf(8, 120, { beats: 8, hits })
      const plan = planned(loop, { bpm: 110, key: major(D) })
      expect(plan.semitones).toBe(0)
      expect(plan.said).toMatch(/key is not known/)
      expect(planned({ ...loop, key: minor(A) }, { bpm: 110 }).semitones).toBe(0)
    }
  })

  it('takes one that is known by the root of its key alone in the mode of the piece', () => {
    const riff = loopOf(8, 120, { beats: 8, hits: true, keyRoot: C })
    // The way is the one from root to root, up or down, whichever is shorter.
    for (const [key, semitones, from] of [
      [minor(A), -3, 'from C minor to A minor'],
      [major(A), -3, 'from C major to A major'],
      [minor(E_FLAT), 3, 'from C minor to Eb minor'],
      [major(D), 2, 'from C major to D major'],
    ] as const) {
      const plan = planned(riff, { bpm: 120, key })
      expect(plan.semitones).toBe(semitones)
      expect(plan.how).toBe('cut')
      expect(plan.said).toContain(from)
      expect(plan.said).toMatch(
        /; it is in C, major or minor not heard, and is taken in the mode of the piece$/,
      )
    }
  })

  it('brings such a one to the root of a piece in a mode, and not to that of the key with its notes', () => {
    const riff = loopOf(8, 120, { beats: 8, hits: true, keyRoot: C })
    const inMode = (root: number, scale: string): PieceKey => ({
      ...major(C),
      own: { root, scale },
    })
    for (const [key, semitones, from] of [
      [inMode(D, 'dorian'), 2, 'from C dorian to D dorian'],
      [inMode(4, 'phrygian'), 4, 'from C phrygian to E phrygian'],
      [inMode(A, 'aeolian'), -3, 'from C aeolian to A aeolian'],
    ] as const) {
      const plan = planned(riff, { bpm: 120, key })
      expect(plan.semitones).toBe(semitones)
      expect(plan.said).toContain(from)
      expect(plan.said).toContain(
        '; it is in C, major or minor not heard, and is taken in the mode',
      )
    }
    const its = { bpm: 120, key: inMode(D, 'dorian') }
    expect(planned({ ...riff, keyRoot: D }, its)).toMatchObject({ how: 'as it is', semitones: 0 })
    // One whose key is known goes by its notes there too.
    const known = loopOf(8, 120, { beats: 8, hits: true, key: major(D) })
    expect(planned(known, its)).toMatchObject({ semitones: -2 })
    expect(planned(known, its).said).toContain('from D major to C major')
  })

  it('says so too where such a loop has the root of the piece, and not where the piece has no key', () => {
    const riff = loopOf(8, 120, { beats: 8, hits: true, keyRoot: C })
    const plan = planned(riff, { bpm: 120, key: minor(C) })
    expect(plan).toMatchObject({ how: 'as it is', semitones: 0 })
    expect(plan.said).toBe(
      'it holds 8 beats at 120 BPM and is played as it is; ' +
        'it is in C, major or minor not heard, and is taken in the mode of the piece',
    )
    for (const key of [undefined, null]) {
      expect(planned(riff, { bpm: 120, key }).said).toBe(
        'it holds 8 beats at 120 BPM and is played as it is',
      )
    }
  })

  it('goes by a key that is known, and leaves what has none, whatever root is given with it', () => {
    const known = loopOf(8, 120, { beats: 8, key: minor(A), keyRoot: C })
    expect(planned(known, { bpm: 120, key: minor(C) }).semitones).toBe(3)
    const drums = loopOf(8, 120, { beats: 8, key: null, keyRoot: C })
    expect(planned(drums, { bpm: 120, key: minor(A) })).toMatchObject({
      ...{ semitones: 0, said: 'it holds 8 beats at 120 BPM and is played as it is' },
    })
  })

  it('moves a loop with hits to the piece’s key too, and cuts it all the same', () => {
    const riff = loopOf(8, 120, { beats: 8, hits: true, key: minor(A) })
    for (const bpm of [110, 120]) {
      const plan = planned(riff, { bpm, key: minor(C) })
      expect(plan.semitones).toBe(3)
      expect(plan.how).toBe('cut')
      expect(plan.said).toContain('A minor')
    }
    expect(planned(riff, { bpm: 120, key: major(C) }).how).toBe('as it is')
  })

  it('leaves a loop that has no key as it is, and has nothing to say of that', () => {
    const drums = loopOf(8, 120, { beats: 8, hits: true, key: null })
    const plan = planned(drums, { bpm: 120, key: minor(C) })
    expect(plan.how).toBe('as it is')
    expect(plan.said).not.toMatch(/key/)
  })
})

describe('a loop that does not fit', () => {
  it('is refused past a quarter, with both tempos, how far off it is and which would fit', () => {
    // Three beats, so that half of them is no count: 160 to 100 is 60 percent longer.
    expect(refused(loopOf(3, 160, { beats: 3 }), { bpm: 100 })).toBe(
      'it is at 160 BPM and would have to slow by 38 percent for 100; one from 75 to 125 BPM would fit',
    )
    // Half of it, at 87, would have to speed up by 38 percent.
    expect(refused(loopOf(8, 174, { tempo: 174 }), { bpm: 120 })).toBe(
      'it is at 174 BPM and would have to slow by 31 percent for 120; one from 90 to 150 BPM would fit',
    )
  })

  it('is refused by the count that comes nearest, and that is said where another was read', () => {
    // As 60 it would have to play at nearly three times its speed, and as 120 at 1.42 times.
    expect(refused(loopOf(8, 60, { tempo: 60 }), { bpm: 170 })).toBe(
      'read as 8 beats at 60 BPM; even as 16 beats it is at 120 BPM and would have to speed up ' +
        'by 42 percent for 170; one from 128 to 212 BPM would fit',
    )
    expect(refused(loopOf(8, 65, { beats: 8 }), { bpm: 96 })).toBe(
      'read as 8 beats at 65 BPM; even as 16 beats it is at 130 BPM and would have to slow ' +
        'by 26 percent for 96; one from 72 to 120 BPM would fit',
    )
  })

  it('names only tempos that do fit', () => {
    for (const bpm of [61, 96, 118, 133.3, 174]) {
      const why = refused(loopOf(3, bpm * 1.6, { beats: 3 }), { bpm })
      const [, low, high] = /one from (\d+) to (\d+) BPM would fit/.exec(why) ?? []
      for (const tempo of [Number(low), Number(high)]) {
        expect(planned(loopOf(3, tempo, { beats: 3 }), { bpm }).beats).toBe(3)
      }
      // And all of them: two percent further on either side does not.
      for (const tempo of [Number(low) * 0.98, Number(high) * 1.02]) {
        expect(refused(loopOf(3, tempo, { beats: 3 }), { bpm })).toContain('would fit')
      }
    }
  })

  it('takes one at the very limit whose file is some frames short', () => {
    // Two bars at 120 for a piece at 96 are a quarter longer; ten frames less make it a hair more.
    expect(planned({ seconds: 4 - 10 / 48000, beats: 8, hits: true }, { bpm: 96 }).how).toBe('cut')
  })
})

// --- Loops with known hits and chords with known partials --------------------------------

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const toDb = (power: number): number => 10 * Math.log10(power + 1e-20)

const plan = (how: FitPlan['how'], semitones = 0): FitPlan => ({
  beats: 8,
  ratio: 1,
  semitones,
  how,
  said: '',
})

/** A phrase on a stock instrument, gone through twice and the second kept: it rings from its end into its start. */
async function looped(
  instrument: PatchDevice,
  seconds: number,
  notes: readonly PhraseNote[],
): Promise<readonly Float32Array[]> {
  const passes = [0, seconds].flatMap((from) =>
    notes.map((note) => ({ ...note, atSec: from + note.atSec })),
  )
  const { channels } = await renderPatch(
    { id: 'loop', name: 'Loop', category: 'loops', description: '', instrument, effects: [] },
    {
      durationSec: seconds,
      skipSec: seconds,
      phrase: { notes: passes },
      compile: compileFromDisk,
      sliceMs: 0,
    },
  )
  return channels
}

const KICK = 60
const SNARE = 62
const HAT = 65
/** Two bars: hats on every half beat, and two kicks that are pushed off the beat. */
const PATTERN: readonly (readonly [beat: number, key: number, gain: number])[] = [
  ...Array.from({ length: 16 }, (_, i) => [i / 2, HAT, i % 2 ? 0.5 : 0.8] as const),
  ...[0, 2.75, 4, 6.25].map((beat) => [beat, KICK, 0.9] as const),
  ...[1, 3, 5, 7].map((beat) => [beat, SNARE, 0.8] as const),
]
const HIT_BEATS = [...new Set(PATTERN.map(([beat]) => beat))].sort((a, b) => a - b)

const drums = (bpm: number): Promise<readonly Float32Array[]> =>
  looped(
    { deviceId: 'drum-kit', params: { variation: 0 } },
    (8 * 60) / bpm,
    PATTERN.map(([beat, note, gain]) => ({ atSec: (beat * 60) / bpm, durSec: 0.1, note, gain })),
  )

/** A chord of sines, each of them as loud as the next. */
const sines = (partials: readonly number[], seconds: number, turn = 0): Float32Array =>
  Float32Array.from({ length: framesOf(seconds) }, (_, i) =>
    partials.reduce(
      (sum, hz, p) => sum + 0.15 * Math.sin((2 * Math.PI * hz * i) / RATE + p + turn),
      0,
    ),
  )

/** Whether two recordings are the same to the last bit. The runner takes longer to say so of seconds than any fit does. */
const isSame = (a: readonly Float32Array[], b: readonly Float32Array[]): boolean =>
  a.length === b.length &&
  a.every((x, c) => x.length === b[c].length && x.every((value, i) => Object.is(value, b[c][i])))

const noise = (seconds: number, gain: number, seed: number): Float32Array => {
  const chance = seededRandom(seed, 'noise')
  return Float32Array.from({ length: framesOf(seconds) }, () => gain * (2 * chance() - 1))
}

/** Lays a sound into a loop from a frame on, round its end. */
function lay(x: Float32Array, at: number, sound: (t: number) => number): void {
  for (let i = 0; i < x.length; i += 1) x[(at + i) % x.length] += sound(i / RATE)
}

/** The knock of a hit: noise, over in some 20 ms. */
function knock(seed: number): (t: number) => number {
  const chance = seededRandom(seed, 'knock')
  return (t) => (2 * chance() - 1) * Math.exp(-t / 0.004)
}

/** A note plucked from rest: it begins at nought and has no sharp corner anywhere. */
const pluck = (t: number, hz = 330): number =>
  0.5 * (1 - Math.exp(-t / 0.0005)) * Math.exp(-t / 0.1) * Math.sin(2 * Math.PI * hz * t)

/** A knock that rings on at 180 Hz and dies away to a third in every `tail` seconds. */
function ringing(x: Float32Array, at: number, gain: number, tail = 0.22): void {
  const knocked = knock(at)
  lay(x, at, (t) => {
    const ring = Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t / tail)
    return gain * (0.5 * knocked(t) + 0.4 * ring)
  })
}

/** The power of a loop gone round, in a bell-shaped window of `seconds` about a place in it. */
function powerAt(channels: readonly Float32Array[], centre: number, seconds: number): number {
  const size = framesOf(seconds)
  let sum = 0
  let weight = 0
  for (let i = 0; i < size; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size)
    weight += w
    for (const x of channels) {
      const at = (((Math.round(centre) - (size >> 1) + i) % x.length) + x.length) % x.length
      sum += w * x[at] * x[at]
    }
  }
  return sum / weight
}

/** The level of `out` against `audio`, place by place, in dB: the most it is off. */
function levelOff(
  out: readonly Float32Array[],
  audio: readonly Float32Array[],
  seconds: number,
): number {
  let most = 0
  for (let part = 0; part < 1; part += 0.02) {
    const is = toDb(powerAt(out, part * out[0].length, seconds))
    const was = toDb(powerAt(audio, part * audio[0].length, seconds))
    most = Math.max(most, Math.abs(is - was))
  }
  return most
}

/** How far in cents the partial of `x` near `hz` is from it. */
function centsOff(x: Float32Array, hz: number): number {
  // Turned back by `hz` the partial all but stands still, and a sum over 10 ms keeps it.
  const block = framesOf(0.01)
  const count = Math.floor(x.length / block)
  const re = new Float64Array(count)
  const im = new Float64Array(count)
  for (let k = 0; k < count; k += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (k + 0.5)) / count)
    for (let i = k * block; i < (k + 1) * block; i += 1) {
      const angle = (2 * Math.PI * hz * i) / RATE
      re[k] += w * x[i] * Math.cos(angle)
      im[k] -= w * x[i] * Math.sin(angle)
    }
  }
  let best = 0
  let most = -1
  for (let cents = -80; cents <= 80; cents += 0.25) {
    const step = (2 * Math.PI * hz * (2 ** (cents / 1200) - 1) * block) / RATE
    let sumRe = 0
    let sumIm = 0
    for (let k = 0; k < count; k += 1) {
      sumRe += re[k] * Math.cos(step * k) + im[k] * Math.sin(step * k)
      sumIm += im[k] * Math.cos(step * k) - re[k] * Math.sin(step * k)
    }
    const power = sumRe * sumRe + sumIm * sumIm
    if (power > most) [most, best] = [power, cents]
  }
  return best
}

/** The level of every step of a third of a hertz in a loop gone through again and again. */
function spectrum(x: Float32Array): Float64Array {
  const size = 1 << 17
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let i = 0; i < size; i += 1) {
    re[i] = x[i % x.length] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)) ** 2
  }
  fft(re, im)
  return Float64Array.from({ length: size / 2 }, (_, k) => Math.hypot(re[k], im[k]))
}

/** How much of a sound is none of its partials, each 3 Hz to either side, in dB under the whole. */
function beside(x: Float32Array, partials: readonly number[]): number {
  let all = 0
  let off = 0
  spectrum(x).forEach((level, k) => {
    const hz = (k * RATE) / (1 << 17)
    all += level * level
    if (partials.every((partial) => Math.abs(hz - partial) > 3)) off += level * level
  })
  return toDb(off / all)
}

/** How far in cents the spectrum of `b` has to be moved down to lie best on that of `a`, 100 Hz and up. */
function spectrumShift(a: Float32Array, b: Float32Array): number {
  const [was, is] = [a, b].map((x) => {
    const levels = spectrum(x)
    return Float64Array.from({ length: 6000 }, (_, cent) => {
      const bin = (100 * 2 ** (cent / 1200) * (1 << 17)) / RATE
      const below = Math.floor(bin)
      return levels[below] + (bin - below) * (levels[below + 1] - levels[below])
    })
  })
  let best = 0
  let most = -1
  for (let shift = -60; shift <= 60; shift += 1) {
    let sum = 0
    for (let cent = 60; cent < was.length - 60; cent += 1) sum += was[cent] * is[cent + shift]
    if (sum > most) [most, best] = [sum, shift]
  }
  return best
}

/**
 * The sharpest corner of a loop gone round from one frame up to another. A
 * third difference: a step or a bend stands out of it by far, where a bare
 * step between two frames hides in any loud low note.
 */
function sharpest(x: Float32Array, from: number, to: number): number {
  const n = x.length
  let most = 0
  for (let i = from; i < to; i += 1) {
    const at = (back: number): number => x[(i - back + 2 * n) % n]
    most = Math.max(most, Math.abs(at(0) - 3 * at(1) + 3 * at(2) - at(3)))
  }
  return most
}

/** The sharpest corner of a loop where its end meets its start, and elsewhere within `seconds` of there. */
function corners(x: Float32Array, seconds: number): { join: number; inside: number } {
  const reach = Math.min(framesOf(seconds), x.length >> 1)
  return {
    join: sharpest(x, 0, 3),
    inside: Math.max(sharpest(x, -reach, 0), sharpest(x, 3, reach)),
  }
}

/** The sharpest corner a chord of such sines can have by itself. */
const ownCorner = (partials: readonly number[]): number =>
  partials.reduce((sum, hz) => sum + 0.15 * ((2 * Math.PI * hz) / RATE) ** 3, 0)

/** Where, within 5 ms of `near`, `out` holds the frames of `audio` from `from` on, every one the same; or null. */
function copiedAt(
  out: readonly Float32Array[],
  audio: readonly Float32Array[],
  from: number,
  frames: number,
  near: number,
): number | null {
  const size = out[0].length
  for (let at = near - framesOf(0.005); at <= near + framesOf(0.005); at += 1) {
    const same = audio.every((x, c) => {
      let i = 0
      while (i < frames && out[c][(at + i + size) % size] === x[(from + i) % x.length]) i += 1
      return i === frames
    })
    if (same) return at
  }
  return null
}

/** The hit of a loop that `t` seconds into it once it is cut come after, and how long it was up to the next. */
function hitBefore(
  t: number,
  hits: readonly number[],
  seconds: number,
  ratio: number,
): { readonly hit: number; readonly gap: number } {
  let i = hits.length - 1
  while (i > 0 && hits[i] * ratio > t) i -= 1
  return {
    hit: hits[i],
    gap: (i + 1 < hits.length ? hits[i + 1] : hits[0] + seconds) - hits[i],
  }
}

/**
 * Where in a loop what is heard `t` seconds into it once it is cut comes from
 * where it is spread out evenly. A hit and the 60 ms after it, or half the way to
 * the next, are as they were; what follows is spread over what is left.
 */
function cameFrom(t: number, hits: readonly number[], seconds: number, ratio: number): number {
  const { hit, gap } = hitBefore(t, hits, seconds, ratio)
  const kept = Math.min(0.06, gap / 2)
  const after = t - hit * ratio
  if (after < kept) return hit + after
  return hit + kept + ((after - kept) * (gap - kept)) / (gap * ratio - kept)
}

/**
 * Where it may come from where it goes on at its own pace. In its last part, 34 ms
 * and half of what is put in, it goes over to how the file leads up to the next
 * hit, and from there on is something between the two.
 */
function mayBe(t: number, hits: readonly number[], seconds: number, ratio: number): number[] {
  const { hit, gap } = hitBefore(t, hits, seconds, ratio)
  const longer = gap * ratio - gap
  const after = t - hit * ratio
  const own = Math.min(gap, gap * ratio) - 0.04 - Math.max(0, longer) / 2
  if (after < own) return [hit + after]
  return Array.from({ length: 5 }, (_, k) => hit + Math.min(gap - 0.006, after - (k / 4) * longer))
}

/** Calls `each` for every 2.5 ms of a loop that was cut, from `after` each hit up to the next. */
function eachRinging(
  hits: readonly number[],
  seconds: number,
  ratio: number,
  after: number,
  each: (t: number) => void,
): void {
  hits.forEach((hit, i) => {
    const next = i + 1 < hits.length ? hits[i + 1] : hits[0] + seconds
    for (let t = hit * ratio + after; t < next * ratio - 0.025; t += 0.0025) each(t)
  })
}

/** The most the level of what rings on at 180 Hz is off, in dB, two waves at a time. */
function ringingOff(out: Float32Array, audio: Float32Array, hits: readonly number[]): number {
  const [seconds, ratio] = [audio.length / RATE, out.length / audio.length]
  let most = 0
  eachRinging(hits, seconds, ratio, 0.03, (t) => {
    const was = mayBe(t, hits, seconds, ratio).map((at) => {
      return toDb(powerAt([audio], framesOf(at), 2 / 180))
    })
    const is = toDb(powerAt([out], framesOf(t), 2 / 180))
    if (Math.max(...was) > -70) most = Math.max(most, is - Math.max(...was), Math.min(...was) - is)
  })
  return most
}

describe('a loop with hits, cut at them', () => {
  it.each([
    [120, 96],
    [100, 120],
  ])(
    'from %i to %i has its hits on the grid, the first 50 ms of each as they were',
    async (from, to) => {
      const audio = await drums(from)
      const seconds = (8 * 60) / to
      const out = fitLoop(audio, RATE, plan('cut'), { seconds }, detectOnsets(audio, RATE))
      expect(out.map((x) => x.length)).toEqual([framesOf(seconds), framesOf(seconds)])

      const grid = HIT_BEATS.map((beat) => (beat * 60) / to)
      const heard = detectOnsets(out, RATE)
      expect(heard).toHaveLength(grid.length)
      heard.forEach((at, i) => expect(Math.abs(at - grid[i]), `hit ${i}`).toBeLessThan(0.005))

      HIT_BEATS.forEach((beat, i) => {
        const was = framesOf((beat * 60) / from)
        expect(
          copiedAt(out, audio, was, framesOf(0.05), framesOf(grid[i])),
          `hit ${i}`,
        ).not.toBeNull()
      })
    },
  )

  it('finds where a hit begins from an onset that is 10 ms early or late', async () => {
    const audio = await drums(120)
    const off = HIT_BEATS.map((beat, i) => Math.max(0, beat / 2 + (i % 2 ? 0.01 : -0.01)))
    const out = fitLoop(audio, RATE, plan('cut'), { seconds: 5 }, off)
    for (const beat of HIT_BEATS) {
      const near = framesOf(beat * 0.625)
      const at = copiedAt(out, audio, framesOf(beat / 2), framesOf(0.05), near)
      expect(at, `beat ${beat}`).not.toBeNull()
      expect(Math.abs((at ?? 0) - near), `beat ${beat}`).toBeLessThan(framesOf(0.001))
    }
  })

  it('finds where a hit begins under a chord that goes on', async () => {
    const chord = sines([220, 277.25, 330, 440], 4)
    const audio = (await drums(120)).map((x) => x.map((value, i) => value + 0.4 * chord[i]))
    const late = HIT_BEATS.map((beat) => beat / 2 + 0.008)
    const [out] = fitLoop(audio, RATE, plan('cut'), { seconds: 5 }, late)
    for (const beat of HIT_BEATS) {
      // The hit is where the result is most like it.
      let best = 0
      let least = Infinity
      for (let off = -240; off <= 240; off += 1) {
        let apart = 0
        for (let i = 0; i < 480; i += 1) {
          const is = out[(framesOf(beat * 0.625) + off + i + out.length) % out.length]
          apart += (is - audio[0][framesOf(beat / 2) + i]) ** 2
        }
        if (apart < least) [least, best] = [apart, off]
      }
      expect(Math.abs(best), `beat ${beat}`).toBeLessThan(framesOf(0.001))
    }
  })

  it.each([
    [3, 1],
    [-4, 1],
    [6, 1.25],
    [-6, 0.75],
  ])(
    'moved by %i semitones at %f its length has every note at its new pitch and its old place',
    (semitones, ratio) => {
      const notes = [0.02, 0.5, 0.75, 1.25, 1.6].map((at, i) => ({ at, hz: 220 + 60 * i }))
      const x = new Float32Array(framesOf(2))
      for (const { at, hz } of notes) lay(x, framesOf(at), (t) => pluck(t, hz))
      const hits = notes.map(({ at }) => at)
      const [out] = fitLoop([x], RATE, plan('cut', semitones), { seconds: 2 * ratio }, hits)
      expect(out).toHaveLength(framesOf(2 * ratio))
      notes.forEach(({ at, hz }, i) => {
        // What rings on before it is as loud as it was at that time after its own stroke. In the last
        // 3 ms it is as soft as it was before this one, so a note begins where it is loud again.
        const near = framesOf(at * ratio)
        let begins = near - framesOf(0.003)
        while (Math.abs(out[(begins + out.length) % out.length]) < 0.1) begins += 1
        expect(Math.abs(begins - near), `note ${i}`).toBeLessThan(framesOf(0.0015))
        const heard = out.slice(begins, begins + framesOf(0.15))
        expect(Math.abs(centsOff(heard, hz * 2 ** (semitones / 12))), `note ${i}`).toBeLessThan(5)
      })
    },
  )

  it.each([1.25, 1.1, 0.9, 0.75])(
    'made %f as long keeps its own swing and the level of what rings on, with no gap and no second hit',
    (ratio) => {
      // Six uneven hits that ring into one another and round the end, where the first is a hair late.
      const hits = [0.02, 0.43, 0.52, 1.02, 1.4, 1.71]
      const x = new Float32Array(framesOf(2))
      hits.forEach((at, i) => ringing(x, framesOf(at), i % 2 ? 0.5 : 0.9))
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, hits)
      hits.forEach((at, i) => {
        const near = framesOf(at * ratio)
        const copied = copiedAt([out], [x], framesOf(at), framesOf(0.04), near)
        expect(copied, `hit ${i}`).not.toBeNull()
        expect(Math.abs((copied ?? 0) - near), `hit ${i}`).toBeLessThan(framesOf(0.001))
        // What rings on runs into it with no more of a corner than it had.
        const [is, was] = [[out, copied ?? 0] as const, [x, framesOf(at)] as const].map(
          ([of, to]) => sharpest(of, to - framesOf(0.003), to),
        )
        expect(is, `up to hit ${i}`).toBeLessThan(2 * was)
      })
      expect(ringingOff(out, x, hits)).toBeLessThan(1.5)
      const { join, inside } = corners(out, 0.04)
      expect(join).toBeLessThan(2 * inside)
    },
  )

  it.each([1.25, 1.1, 0.9, 0.75])(
    'made %f as long keeps a hit on its first frame there, with nothing of it before the end',
    (ratio) => {
      // Knocks, so that there is silence up to each: what is heard early can only be the hit itself.
      const x = new Float32Array(framesOf(2))
      for (const at of [0, 0.5, 1.5]) lay(x, framesOf(at), knock(at))
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, [0, 0.5, 1.5])
      expect(out.slice(0, framesOf(0.05))).toEqual(x.slice(0, framesOf(0.05)))
      // A knock is never quite over: what is left of the one before is less than this by then.
      expect(out.slice(-framesOf(0.05)).every((value) => Math.abs(value) < 1e-30)).toBe(true)
    },
  )

  it.each([1.25, 0.75])('made %f as long keeps the level of what dies away fast', (ratio) => {
    const x = new Float32Array(framesOf(2))
    for (const at of [0.1, 1.1]) ringing(x, framesOf(at), 0.8, 0.06)
    const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, [0.1, 1.1])
    expect(ringingOff(out, x, [0.1, 1.1])).toBeLessThan(1.5)
  })

  it.each([1.25, 1.1, 0.9, 0.75])(
    'made %f as long keeps a chord that goes on under the hits, with no corner where its pieces meet',
    (ratio) => {
      const chord = [220, 277.5, 330, 440, 660]
      const hits = [0.1, 0.6, 1.1, 1.6]
      const x = sines(chord, 2)
      for (const at of hits) lay(x, framesOf(at), knock(at))
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, hits)
      hits.forEach((hit, i) => {
        const next = i + 1 < hits.length ? hits[i + 1] : hits[0] + 2
        // From where nothing of the knock is left up to a hair before the next.
        const [from, to] = [framesOf(hit * ratio + 0.08), framesOf(next * ratio - 0.001)]
        expect(sharpest(out, from, to), `after ${hit}`).toBeLessThan(1.5 * ownCorner(chord))
      })
      eachRinging(hits, 2, ratio, 0.08, (t) => {
        const level = toDb(powerAt([out], framesOf(t), 0.04)) - toDb((chord.length * 0.15 ** 2) / 2)
        expect(Math.abs(level), `${t.toFixed(3)} s`).toBeLessThan(1.5)
      })
    },
  )

  it.each([1.1, 0.9])(
    'made %f as long opens no gap in a note under the hits that has half a wave over',
    (ratio) => {
      // Half a second of 150 Hz gains or loses 50 ms, which is seven waves and a half.
      const hits = [0.1, 0.6, 1.1, 1.6]
      const x = sines([150], 2)
      for (const at of hits) lay(x, framesOf(at), knock(at))
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, hits)
      eachRinging(hits, 2, ratio, 0.05, (t) => {
        const level = toDb(powerAt([out], framesOf(t), 2 / 150)) - toDb(0.15 ** 2 / 2)
        expect(Math.abs(level), `${t.toFixed(3)} s`).toBeLessThan(1)
      })
    },
  )

  it.each([1.25, 0.75])(
    'made %f as long leaves soft noise soft after a ring that breaks off',
    (ratio) => {
      const hits = [0.1, 1.1]
      const x = noise(2, 1e-4, 5)
      const own = sharpest(x, 0, x.length)
      for (const at of hits) {
        const knocked = knock(at)
        lay(x, framesOf(at), (t) => {
          // Half a second of it, and 10 ms for it to go.
          const gone = Math.min(1, Math.max(0, (t - 0.5) / 0.01))
          const left = 0.5 + 0.5 * Math.cos(Math.PI * gone)
          return knocked(t) + 0.3 * left * Math.sin(2 * Math.PI * 180 * t)
        })
      }
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, hits)
      for (const hit of hits) {
        const [from, to] = [framesOf(hit * ratio + 0.08), framesOf((hit + 1) * ratio - 0.001)]
        // The ring itself has no corners to speak of beside those of the noise.
        expect(sharpest(out, from, to), `after ${hit}`).toBeLessThan(5 * own)
      }
    },
  )

  it.each([1.25, 0.75])('made %f as long goes through what rings on evenly', (ratio) => {
    // After each of two knocks a tone falls from 800 Hz to 400 in a second.
    const hits = [0.1, 1.1]
    const falling = (t: number): number => 800 - 400 * t
    const x = new Float32Array(framesOf(2))
    for (const at of hits) {
      const knocked = knock(at)
      lay(x, framesOf(at), (t) =>
        t < 1 ? knocked(t) + 0.3 * Math.sin(2 * Math.PI * (800 - 200 * t) * t) : 0,
      )
    }
    const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2 * ratio }, hits)
    eachRinging(hits, 2, ratio, 0.06, (t) => {
      const from = cameFrom(t, hits, 2, ratio)
      // The pitch from where the first and the last wave of 40 ms begin.
      const begins: number[] = []
      for (let i = framesOf(t - 0.02); i < framesOf(t + 0.02); i += 1) {
        const [before, after] = [out[i % out.length], out[(i + 1) % out.length]]
        if (before < 0 && after >= 0) begins.push(i + before / (before - after))
      }
      const hz = ((begins.length - 1) * RATE) / (begins[begins.length - 1] - begins[0])
      const was = falling(from < hits[1] ? from - hits[0] : from - hits[1])
      // 20 Hz are 50 ms of it.
      expect(Math.abs(hz - was), `${t.toFixed(3)} s`).toBeLessThan(20)
    })
  })

  it('never goes back into a hit to make what follows longer', () => {
    // Hits 30 ms apart, so that there is hardly anything else to go back to.
    const x = new Float32Array(framesOf(1))
    const hits = Array.from({ length: 12 }, (_, i) => 0.1 + i * 0.03)
    for (const at of hits) lay(x, framesOf(at), knock(at))
    const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 1.25 }, hits)
    for (const hit of hits.slice(0, -1)) {
      for (let after = 0.006; after < 0.0335; after += 0.0005) {
        const t = hit * 1.25 + after
        const those = mayBe(t, hits, 1, 1.25)
        const was = those.map((from) => toDb(powerAt([x], framesOf(from), 0.004)))
        const is = toDb(powerAt([out], framesOf(t), 0.004))
        expect(is - Math.max(...was), `${(after * 1000).toFixed(1)} ms after ${hit}`).toBeLessThan(
          7,
        )
      }
    }
  })

  it.each([
    [7, 1.25, 0.12],
    [-7, 0.747, 0.06],
  ])(
    'moved %i semitones and made %f as long has each hit once, with hits %f s apart',
    (semitones, ratio, apart) => {
      // The two together make what rings on nearly twice as long, or leave less than half of it.
      const hits = Array.from({ length: 8 }, (_, i) => (i + 0.5) * apart)
      const x = new Float32Array(framesOf(8 * apart))
      for (const at of hits) lay(x, framesOf(at), knock(at))
      const seconds = 8 * apart * ratio
      const [out] = fitLoop([x], RATE, plan('cut', semitones), { seconds }, hits)
      expect(out.every(Number.isFinite)).toBe(true)
      for (const hit of hits) {
        const at = hit * ratio
        expect(toDb(powerAt([out], framesOf(at + 0.002), 0.004)), `at ${hit}`).toBeGreaterThan(-20)
        for (let t = at + 0.036; t < at + apart * ratio - 0.004; t += 0.001) {
          expect(toDb(powerAt([out], framesOf(t), 0.004)), `${t.toFixed(3)} s`).toBeLessThan(-45)
        }
      }
    },
  )

  it('knows a first hit that nobody heard, since the last ones still ring there', () => {
    // Three struck bars, each at its loudest from its first frame on.
    const hits = [0, 0.6, 1.3]
    const x = new Float32Array(framesOf(2))
    for (const at of hits) {
      lay(x, framesOf(at), (t) => 0.5 * Math.cos(2 * Math.PI * 660 * t) * Math.exp(-t / 0.2))
    }
    const out = fitLoop([x], RATE, plan('cut'), { seconds: 2.4 }, hits.slice(1))
    expect(copiedAt(out, [x], 0, framesOf(0.05), 0)).not.toBeNull()
    // Nor is it taken for a file that breaks off there, and faded in.
    const asItIs = fitLoop([x], RATE, plan('as it is'), { seconds: 2 }, hits.slice(1))
    expect(isSame(asItIs, [x])).toBe(true)
  })

  it.each([
    [8, 10],
    [12, 8],
    [8, 4],
  ])(
    'knows a first note that comes up in %i ms, %i dB over the last one, and plays it once',
    (ms, db) => {
      const x = new Float32Array(framesOf(2))
      const level = (t: number): number => 0.5 * 10 ** ((-db / 20) * (t / 0.5))
      for (const at of [0, 0.5, 1, 1.5]) {
        lay(x, framesOf(at), (t) => {
          const up = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (t * 1000) / ms))
          const down = Math.max(0, Math.min(1, (0.6 - t) / 0.1))
          return level(t) * up * down * Math.sin(2 * Math.PI * 440 * t)
        })
      }
      const [out] = fitLoop([x], RATE, plan('cut'), { seconds: 2.5 }, [0.5, 1, 1.5])
      // Up to it there is only the last note, dying away.
      for (let before = 0.01; before < 0.08; before += 0.0025) {
        const is = toDb(powerAt([out], framesOf(2.5 - before), 0.01))
        const was = toDb(level(0.5 - before / 1.25) ** 2 / 2)
        expect(is - was, `${(before * 1000).toFixed(1)} ms before it`).toBeLessThan(1.5)
      }
    },
  )
})

describe('a sustained loop, stretched', () => {
  /** Whole waves in four seconds, and at nine tenths and eleven tenths of it half a wave over. */
  const PARTIALS = [111.25, 221.25, 278.75, 331.25, 661.25]

  it.each([1.1, 0.9])(
    'made %f as long keeps the pitch and level of a chord of sines and goes round',
    (ratio) => {
      const audio = [sines(PARTIALS, 4)]
      const out = fitLoop(audio, RATE, plan('stretched'), { seconds: 4 * ratio }, [])
      expect(out.map((x) => x.length)).toEqual([framesOf(4 * ratio)])
      for (const hz of PARTIALS) expect(Math.abs(centsOff(out[0], hz)), `${hz} Hz`).toBeLessThan(5)
      expect(levelOff(out, audio, 0.1)).toBeLessThan(1)
      const { join, inside } = corners(out[0], 4)
      expect(join).toBeLessThan(1.5 * inside)
      expect(inside).toBeLessThan(1.5 * ownCorner(PARTIALS))
      // Where the pieces overlap they make no sound of their own.
      expect(beside(out[0], PARTIALS)).toBeLessThan(-50)
    },
  )

  it.each([1.1, 0.9])(
    'is also what becomes of a chord that was to be cut, made %f as long, since it has no hit',
    (ratio) => {
      const audio = [sines(PARTIALS, 4)]
      const [out] = fitLoop(audio, RATE, plan('cut'), { seconds: 4 * ratio }, [])
      for (const hz of PARTIALS) expect(Math.abs(centsOff(out, hz)), `${hz} Hz`).toBeLessThan(5)
      expect(beside(out, PARTIALS)).toBeLessThan(-50)
    },
  )

  it.each([1.1, 0.9])(
    'made %f as long keeps the pitch and level of a rendered pad and goes round',
    async (ratio) => {
      const notes = [45, 57, 60, 64].map((note) => ({ atSec: 0, durSec: 3.9, note, gain: 0.7 }))
      const audio = await looped({ deviceId: 'aurora', preset: 'Soft horns' }, 4, notes)
      const out = fitLoop(audio, RATE, plan('stretched'), { seconds: 4 * ratio }, [])
      expect(Math.abs(spectrumShift(audio[0], out[0]))).toBeLessThan(5)
      expect(levelOff(out, audio, 0.4)).toBeLessThan(1)
      for (const x of out) {
        const { join, inside } = corners(x, 0.5)
        expect(join).toBeLessThan(1.5 * inside)
      }
    },
  )

  it.each([3, -4])(
    'moved by %i semitones has every partial there and its length kept',
    (semitones) => {
      const audio = [sines(PARTIALS, 4)]
      const out = fitLoop(audio, RATE, plan('stretched', semitones), { seconds: 4 }, [])
      expect(out[0]).toHaveLength(framesOf(4))
      for (const hz of PARTIALS) {
        const moved = hz * 2 ** (semitones / 12)
        expect(Math.abs(centsOff(out[0], moved)), `${hz} Hz`).toBeLessThan(5)
      }
      expect(levelOff(out, audio, 0.1)).toBeLessThan(1)
      const { join, inside } = corners(out[0], 4)
      expect(join).toBeLessThan(1.5 * inside)
    },
  )

  it('is moved by any of the twelve ways there are', () => {
    for (let semitones = -6; semitones <= 6; semitones += 1) {
      const hz = 1000 * 2 ** (semitones / 12)
      const [out] = fitLoop(
        [sines([1000], 1)],
        RATE,
        plan('stretched', semitones),
        { seconds: 1 },
        [],
      )
      expect(Math.abs(centsOff(out, hz)), `${semitones} semitones`).toBeLessThan(3)
    }
  })

  it('keeps low notes in tune that lie ten waves a second apart', () => {
    const low = [55, 65.5, 82.5, 98]
    const out = fitLoop([sines(low, 4)], RATE, plan('stretched'), { seconds: 4.4 }, [])
    for (const hz of low) expect(Math.abs(centsOff(out[0], hz)), `${hz} Hz`).toBeLessThan(5)
  })

  it.each([1.2, 0.8])('made %f as long keeps the level of noise', (ratio) => {
    const audio = [noise(2, 0.2, 2)]
    const out = fitLoop(audio, RATE, plan('stretched'), { seconds: 2 * ratio }, [])
    expect(levelOff(out, audio, 0.2)).toBeLessThan(1)
  })

  it('moves both channels together, so that the picture stays', () => {
    // Sines a quarter of a wave apart, the right ones half as loud.
    const right = sines(PARTIALS, 4, Math.PI / 2).map((value) => value / 2)
    const out = fitLoop([sines(PARTIALS, 4), right], RATE, plan('stretched'), { seconds: 4.4 }, [])
    for (const hz of PARTIALS) {
      const [l, r] = out.map((x) => {
        let re = 0
        let im = 0
        for (let i = 0; i < x.length; i += 1) {
          const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)
          re += w * x[i] * Math.cos((2 * Math.PI * hz * i) / RATE)
          im -= w * x[i] * Math.sin((2 * Math.PI * hz * i) / RATE)
        }
        return { level: Math.hypot(re, im), turn: Math.atan2(im, re) }
      })
      expect(Math.abs(r.level / l.level - 0.5), `${hz} Hz`).toBeLessThan(0.01)
      expect(Math.cos(r.turn - l.turn - Math.PI / 2), `${hz} Hz`).toBeGreaterThan(0.999)
    }

    // And noise, of which the two have a part in common: 0.8 of the power, so 0.6 alike.
    const common = noise(2, 0.2, 3)
    const apart = noise(2, 0.1, 4)
    const [a, b] = fitLoop(
      [common.map((value, i) => value + apart[i]), common.map((value, i) => value - apart[i])],
      RATE,
      plan('stretched'),
      { seconds: 2.4 },
      [],
    )
    const product = (p: Float32Array, q: Float32Array): number =>
      p.reduce((sum, value, i) => sum + value * q[i], 0)
    const alike = product(a, b) / Math.sqrt(product(a, a) * product(b, b))
    expect(Math.abs(alike - 0.6)).toBeLessThan(0.05)
  })
})

describe('a loop whose pitch alone brings it to its length', () => {
  const partials = [220, 331, 997]

  it.each(['cut', 'stretched'] as const)(
    'is read slower or faster and neither cut nor stretched, where it was to be %s',
    (how) => {
      // Hits that are none: cut or stretched at them, the sines would be broken up.
      const hits = [0.5, 1.2, 2.1]
      for (const [semitones, times] of [
        [-12, 2],
        [12, 0.5],
        [24, 0.25],
        [-24, 4],
      ]) {
        const seconds = 4 * times
        const [out] = fitLoop([sines(partials, 4)], RATE, plan(how, semitones), { seconds }, hits)
        expect(out).toHaveLength(framesOf(seconds))
        // Frame by frame what the same sines are at that speed, where it goes round as well.
        const off = out.reduce((most, value, i) => {
          const is = partials.reduce((sum, hz, p) => {
            return sum + 0.15 * Math.sin((2 * Math.PI * hz * i) / times / RATE + p)
          }, 0)
          return Math.max(most, Math.abs(value - is))
        }, 0)
        expect(off, `${semitones} semitones`).toBeLessThan(0.0005)
      }
    },
  )

  it('is brought to it to the frame where it is a hair off', () => {
    const [out] = fitLoop([sines(partials, 4)], RATE, plan('cut', -12), { seconds: 8.03 }, [0.5])
    expect(out).toHaveLength(framesOf(8.03))
    for (const hz of partials) expect(Math.abs(centsOff(out, hz / 2) + 6.5)).toBeLessThan(0.5)
  })
})

describe('a loop played as it is', () => {
  it('is the same frames at its own length', () => {
    const audio = [sines([110, 220], 1), sines([165, 330], 1)]
    const out = fitLoop(audio, RATE, plan('as it is'), { seconds: 1 }, [])
    expect(isSame(out, audio)).toBe(true)
  })

  it('is the same frames with a hit at its join, where what rings on goes round under it', async () => {
    const audio = await drums(120)
    const out = fitLoop(audio, RATE, plan('as it is'), { seconds: 4 }, [0])
    expect(isSame(out, audio)).toBe(true)
    // A low note of whole waves under plucks that begin with a step, a small one beside the note,
    // and under knocks that begin anywhere. On the first frame the step is the hit's own.
    const hits = [0, 0.5, 1, 1.5]
    const sounds = [(t: number) => pluck(t + 0.00003), ...[1, 2, 3, 4, 5, 6].map(knock)]
    for (const sound of sounds) {
      const x = sines([110, 220], 2)
      for (const at of hits) lay(x, framesOf(at), sound)
      expect(isSame(fitLoop([x], RATE, plan('as it is'), { seconds: 2 }, hits), [x])).toBe(true)
    }
  })

  it('is the same frames where the sound itself comes and goes, and is gone at its join', () => {
    for (const seed of [1, 2, 3, 4]) {
      // Sixteen times a second, as in a fast tremolo.
      const x = noise(2, 0.3, seed).map(
        (value, i) => value * (0.5 - 0.5 * Math.cos((2 * Math.PI * 16 * i) / RATE)),
      )
      expect(isSame(fitLoop([x], RATE, plan('as it is'), { seconds: 2 }, []), [x])).toBe(true)
    }
  })

  it('is the same frames where there is a short gap before every note, at its join too', () => {
    // Four notes as loud as one another, each up in 3 ms and let go 6 ms before the next.
    const notes = sines([164, 328], 2).map((value, i) => {
      const t = (i / RATE) % 0.5
      return value * Math.max(0, Math.min(1, t / 0.003, (0.5 - t) / 0.006))
    })
    const hits = [0, 0.5, 1, 1.5]
    const out = fitLoop([notes], RATE, plan('as it is'), { seconds: 2 }, hits)
    expect(isSame(out, [notes])).toBe(true)
  })

  it.each([96, -96, 2999, -2999])(
    'whose length is %i frames off is played that much slower or faster, all the way round',
    (off) => {
      // 96 frames are half a wave of the one and one and a half of the other: laid over itself by
      // so much the loop would go silent.
      const partials = [250, 750]
      const seconds = 20 + off / RATE
      const out = fitLoop([sines(partials, 20)], RATE, plan('as it is'), { seconds }, [])
      expect(out[0]).toHaveLength(framesOf(20) + off)
      const cents = 1200 * Math.log2(20 / seconds)
      for (const hz of partials) expect(Math.abs(centsOff(out[0], hz) - cents)).toBeLessThan(0.5)
      expect(sharpest(out[0], 0, out[0].length)).toBeLessThan(1.5 * ownCorner(partials))
      for (let ms = -20; ms <= 20; ms += 4) {
        const level = toDb(powerAt(out, framesOf(ms / 1000), 0.02))
        expect(Math.abs(level - toDb(0.15 ** 2)), `${ms} ms`).toBeLessThan(0.5)
      }
    },
  )

  it('is itself again once it has as many frames as it was to have', () => {
    // Read slower all the way through, one frame in so many would take hundreds of megabytes of weights.
    const x = sines([110, 220], 2)
    const [out] = fitLoop([x], RATE, plan('as it is'), { seconds: 2 + 1 / RATE }, [])
    expect(isSame([out.subarray(4097)], [x.subarray(4096)])).toBe(true)
  })

  it.each([0.3, 0.9, 1.1, 3])(
    'is stretched where its file is %f times as long as was said of it',
    (times) => {
      const partials = [220, 330]
      const out = fitLoop([sines(partials, 2 * times)], RATE, plan('as it is'), { seconds: 2 }, [])
      expect(out[0]).toHaveLength(framesOf(2))
      for (const hz of partials) expect(Math.abs(centsOff(out[0], hz))).toBeLessThan(5)
      expect(Math.abs(toDb(powerAt(out, RATE, 1)) - toDb(0.15 ** 2))).toBeLessThan(1)
    },
  )
})

describe('a loop whose file does not go round', () => {
  // Cut anywhere, so that its end and its start are far apart.
  const cut = [110.3, 220.9, 277.4]

  it.each(['as it is', 'stretched', 'cut'] as const)('does when it is %s', (how) => {
    const x = sines(cut, 2)
    const hits = how === 'cut' ? [0.5, 1.2] : []
    for (const at of hits) ringing(x, framesOf(at), 0.5)
    expect(corners(x, 0.04).join).toBeGreaterThan(100 * corners(x, 0.04).inside)
    const out = fitLoop([x], RATE, plan(how), { seconds: how === 'as it is' ? 2 : 2.2 }, hits)
    const { join, inside } = corners(out[0], 0.04)
    expect(join).toBeLessThan(1.5 * inside)
    // Nor is there a dip: the level about the join is the level of the chord.
    const chord = toDb((cut.length * 0.15 ** 2) / 2)
    for (let ms = -30; ms <= 30; ms += 5) {
      const level = toDb(powerAt(out, framesOf(ms / 1000), 0.04))
      expect(Math.abs(level - chord), `${ms} ms`).toBeLessThan(1)
    }
  })

  /** A loop as an editor eases it in and out at its ends by itself, over so many ms. */
  const eased = (x: Float32Array, ms: number): Float32Array =>
    x.map((value, i) => value * Math.min(1, Math.min(i, x.length - 1 - i) / framesOf(ms / 1000)))

  it.each([
    ['noise', 4, noise(2, 0.3, 7)],
    ['a chord', 8, sines([440, 554.5, 659.5, 880.5], 2)],
  ])('does where it is %s that was eased in and out at its ends, over %i ms', (_, ms, whole) => {
    /** The level of the softest 10 ms of a loop up to so many ms from its join. */
    const softest = (x: Float32Array, reach: number): number => {
      let least = Infinity
      for (let off = -reach; off <= reach; off += 1) {
        least = Math.min(least, powerAt([x], framesOf(off / 1000), 0.01))
      }
      return toDb(least)
    }
    const x = eased(whole, ms)
    // It went round before that, so there was no hole but what the sound has by itself.
    const itself = softest(whole, 100)
    expect(softest(x, 20)).toBeLessThan(itself - 4)
    // Heard for what it is, and with a hit in its middle, as a pad has where its chord changes.
    for (const [how, seconds, hits] of [
      ['as it is', 2, detectOnsets([x], RATE)],
      ['stretched', 2.2, [1]],
    ] as const) {
      const [out] = fitLoop([x], RATE, plan(how), { seconds }, hits)
      expect(softest(out, 20), how).toBeGreaterThan(itself - 1)
      const { join, inside } = corners(out, 0.04)
      expect(join, how).toBeLessThan(1.5 * inside)
    }
  })

  it.each([0.012, 1.94])('lays nothing over a hit at %f s of 2, nor any of it again', (hit) => {
    const x = eased(noise(2, 0.02, 7), 8)
    lay(x, framesOf(hit), knock(1))
    expect(isSame(fitLoop([x], RATE, plan('as it is'), { seconds: 2 }, [hit]), [x])).toBe(true)
  })

  it('does where it is a low note cut out of a longer one, which is heard as an onset at its start', () => {
    const steepest = (x: Float32Array, from: number, to: number): number => {
      let most = 0
      for (let i = from; i < to; i += 1) {
        const [before, after] = [i - 1, i].map((at) => x[(at + x.length) % x.length])
        most = Math.max(most, Math.abs(after - before))
      }
      return most
    }
    for (const hz of [36.7, 41.2, 55, 98]) {
      for (const from of [0.15, 0.4, 0.65, 0.9]) {
        for (const over of [0.2, 0.4, 0.6, 0.8]) {
          // So many whole waves and a part of one, from somewhere in a wave on.
          const seconds = (Math.round(2 * hz) + over) / hz
          const x = Float32Array.from({ length: framesOf(seconds) }, (_, i) => {
            const angle = 2 * Math.PI * ((hz * i) / RATE + from)
            return 0.4 * Math.sin(angle) + 0.15 * Math.sin(2 * angle) + 0.06 * Math.sin(3 * angle)
          })
          const heard = detectOnsets([x], RATE)
          const [out] = fitLoop([x], RATE, plan('as it is'), { seconds }, heard)
          const reach = framesOf(0.02)
          expect(
            steepest(out, -reach, reach) / steepest(x, 1, x.length),
            `${hz} Hz from ${from} with ${over} over, onsets at ${heard.join(' ')}`,
          ).toBeLessThan(1.5)
        }
      }
    }
  })

  /** Sounds at some places of a loop and a low note under the last of them, all broken off by the file's end. */
  function brokenOff(hits: readonly number[], sound: (at: number) => (t: number) => number) {
    const x = new Float32Array(framesOf(2))
    const add = (at: number, of: (t: number) => number): void => {
      for (let i = framesOf(at); i < x.length; i += 1) x[i] += of(i / RATE - at)
    }
    add(1.5, (t) => 0.5 * Math.min(1, t / 0.02) * Math.sin(350 * t))
    for (const at of hits) add(at, sound(at))
    return x
  }

  it.each([-10, -3, 0, 1, 3, 10])('does with a hit %i ms after the join', (ms) => {
    const hits = [0.5, 1, 1.5, (2 + ms / 1000) % 2].sort((a, b) => a - b)
    // Nothing in the loop has a sharp corner but its join.
    const x = brokenOff(hits, () => pluck)
    const own = sharpest(x, framesOf(0.4), framesOf(1.6))
    expect(sharpest(x, 0, 3)).toBeGreaterThan(50 * own)
    for (const [how, ratio] of [
      ['as it is', 1],
      ['cut', 1.2],
      ['cut', 0.85],
    ] as const) {
      const out = fitLoop([x], RATE, plan(how), { seconds: 2 * ratio }, hits)
      expect(sharpest(out[0], 0, out[0].length), `${how} ${ratio}`).toBeLessThan(5 * own)
      if (ms < 0) continue
      const near = framesOf((ms / 1000) * ratio)
      const copied = copiedAt(out, [x], framesOf(ms / 1000), framesOf(0.05), near)
      expect(copied, `the hit, ${how} ${ratio}`).not.toBeNull()
    }
  })

  it.each([0.1, 0.3, 0.5, 0.7, 0.9])(
    'does with a hit on its first frame and a note held under all of them, begun %f of a wave in',
    (from) => {
      const hits = [0, 0.5, 1, 1.5]
      for (const over of [0.2, 0.4, 0.6, 0.8]) {
        // So many whole waves of 82 Hz and a part of one.
        const x = Float32Array.from(
          { length: framesOf((164 + over) / 82) },
          (_, i) => 0.3 * Math.sin(2 * Math.PI * ((82 * i) / RATE + from)),
        )
        for (const at of hits) {
          for (let i = framesOf(at); i < x.length; i += 1) x[i] += pluck(i / RATE - at)
        }
        const own = sharpest(x, framesOf(0.4), framesOf(1.6))
        expect(sharpest(x, 0, 3)).toBeGreaterThan(20 * own)
        const [out] = fitLoop([x], RATE, plan('as it is'), { seconds: x.length / RATE }, hits)
        expect(sharpest(out, 0, out.length), `${over} of a wave over`).toBeLessThan(5 * own)
        expect(out.slice(0, framesOf(0.4))).toEqual(x.slice(0, framesOf(0.4)))
      }
    },
  )

  it.each([-30, -40, -50])(
    'does with a hit %i ms after the join, which is not heard twice',
    (ms) => {
      const last = 2 + ms / 1000
      // By itself, and 25 ms after another like it, which it does not stand out from.
      for (const hits of [
        [0.5, 1, 1.5, last],
        [0.5, 1, 1.5, last - 0.025, last],
      ]) {
        const x = brokenOff(hits, knock)
        const [out] = fitLoop([x], RATE, plan('as it is'), { seconds: 2 }, hits)
        // The low note has no corners to speak of, so what there is of them is the knock's.
        const was = sharpest(x, -framesOf(0.02), 0)
        expect(sharpest(out, -framesOf(0.02), framesOf(0.005))).toBeLessThan(1.5 * was)
      }
    },
  )
})

describe('a loop there is little to hold on to in', () => {
  const struck = (seconds: number, ...at: number[]): Float32Array => {
    const x = new Float32Array(framesOf(seconds))
    for (const t of at) ringing(x, Math.min(x.length - 1, framesOf(t)), 0.8)
    return x
  }
  const loops: [string, Float32Array[], number[]][] = [
    ['a hit at its very start and one at its very end', [struck(2, 0, 2)], [0, 2]],
    ['two hits 30 ms apart', [struck(2, 0.5, 0.53)], [0.5, 0.53]],
    ['no onsets at all', [struck(2, 0.5)], []],
    ['silence', [new Float32Array(framesOf(2)), new Float32Array(framesOf(2))], [0.5, 1]],
    ['two channels', [struck(1, 0.2), struck(1, 0.6)], [0.2, 0.6]],
    ['50 ms', [struck(0.05, 0.01)], [0.01]],
  ]

  it.each(loops)('%s: so many frames as were asked for, every one a number', (_, audio, onsets) => {
    for (const how of ['as it is', 'cut', 'stretched'] as const) {
      for (const ratio of how === 'as it is' ? [1, 1.004] : [0.8, 1.2]) {
        const seconds = (audio[0].length / RATE) * ratio
        const out = fitLoop(audio, RATE, plan(how), { seconds }, onsets)
        expect(out).toHaveLength(audio.length)
        for (const x of out) {
          expect(x).toHaveLength(framesOf(seconds))
          expect(x.every(Number.isFinite)).toBe(true)
        }
      }
    }
  })

  it('keeps both of two hits 30 ms apart, each where the ratio puts it', () => {
    // With nothing at all before and after them they can be found to the frame.
    const x = new Float32Array(framesOf(2))
    for (const at of [0.5, 0.53]) lay(x, framesOf(at), knock(at))
    const out = fitLoop([x], RATE, plan('cut'), { seconds: 2.4 }, [0.5, 0.53])
    for (const at of [0.5, 0.53]) {
      const near = framesOf(at * 1.2)
      const copied = copiedAt(out, [x], framesOf(at), framesOf(0.012), near)
      expect(copied, `${at} s`).not.toBeNull()
      expect(Math.abs((copied ?? 0) - near), `${at} s`).toBeLessThan(framesOf(0.00025))
    }
  })

  it('stays silent where there was silence', () => {
    for (const how of ['as it is', 'cut', 'stretched'] as const) {
      const out = fitLoop([new Float32Array(framesOf(1))], RATE, plan(how), { seconds: 1.1 }, [0.5])
      expect(out[0].every((value) => value === 0)).toBe(true)
    }
  })
})
