// A cymbal in a piece whose key has none of what it rings on. Nothing is told
// of it, before the piece is rendered or after, whether its name says what it is
// or only the ear can tell. What has a note in its place is told as before.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { type PartSound } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { type PlayedNote } from '../piece/perform'
import { renderPiece } from '../piece/render'
import { lessCymbals, partsHeard } from '../report/harmony-parts'
import { hearTones, thinnedTo } from '../report/tones'
import { cymbalOf } from './cymbal-support'
import { BOTH, inShort } from './harmony-both'
import { heardIn, sampled } from './harmony-support'
import { pieceOf, recording, take } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const struck = (
  name: string,
  audio: PlanarAudio,
  over: Partial<PartSound> = {},
  plays: Partial<Parameters<typeof recording>[1]> = {},
): PartSound => {
  const seconds = audio.channels[0].length / audio.sampleRate
  const takes = () => Promise.resolve([audio])
  return recording(name, { seconds, takes, ...plays }, { role: 'hats', ...over })
}

/** Struck on every quarter over the chords of E flat minor, none of which has an A. */
const inEbMinor = (sound: string, role?: string): JsonObject => ({
  ...{ key: 'Eb minor', tempo: 90, loop: false, feel: { loose: 0, touch: 0, shape: 0 } },
  parts: { keys: { sound: 'tine-piano' }, top: { sound, ...(role && { role }) } },
  sections: {
    A: {
      ...{ bars: 2, chords: 'Ebm | Bbm' },
      play: { keys: '[Eb4 Gb4 Bb4]:4 | [F4 Bb4 Db5]:4', top: 'x... x... x... x...' },
    },
  },
})

/** A bar of metal on an A4, and its next two modes. */
const bar = take(1.5, (sec) => {
  const line = (hz: number, dies: number): number =>
    Math.sin(2 * Math.PI * hz * sec) * Math.exp(-dies * sec)
  const all = line(440, 1.5) + 0.3 * line(1214, 5) + 0.15 * line(2376, 9)
  return 0.4 * Math.min(1, sec / 0.002) * all
})

describe.each(BOTH)('a cymbal %s', (_, told) => {
  // Its strongest line lies at an A, a half step under the B flat of both chords, and is read as a note.
  const ride = cymbalOf({ low: 440, seed: 2 })

  // The bar is told of under a name that says nothing, and the ear would not take it for a cymbal.
  it.each([
    ['its name', 'Ride 4', bar, {}],
    ['how it was made', 'Take 16', bar, { isCymbal: true }],
  ])('gives nothing to tell where it is known by %s', async (_by, name, audio, plays) => {
    expect(inShort(await told(inEbMinor(name), struck(name, audio, {}, plays)))).toEqual([])
  })

  it.each(['hats', 'pad'])('gives nothing to tell as %s where no name says it', async (role) => {
    const unnamed = struck('Take 14', ride, { role: role === 'pad' ? 'pad' : 'hats' })
    expect(inShort(await told(inEbMinor('Take 14'), unnamed))).toEqual([])
  })

  it('is no reason to be silent about a tune that is only called one', async () => {
    const tune = [57, 60, 64, 60, 57, 60, 64, 59]
    const loop = take(4, (sec) => {
      const since = sec % 0.5
      const hz = 440 * 2 ** ((tune[Math.floor(sec / 0.5)] - 69) / 12)
      const wave = [1, 2, 3, 4].reduce(
        (sum, n) => sum + Math.sin(2 * Math.PI * n * hz * sec) / n,
        0,
      )
      return 0.2 * wave * Math.min(1, since / 0.005, (0.5 - since) / 0.02) * Math.exp(-2 * since)
    })
    const over = {
      ...{ key: 'A minor', tempo: 120, loop: false, feel: { loose: 0, touch: 0, shape: 0 } },
      parts: { loop: { sound: 'Joy Ride' }, voice: { sound: 'flute' } },
      sections: { A: { bars: 2, play: { loop: { hold: true }, voice: 'C#5:4 | Bb4:4' } } },
    }
    const facts = { seconds: 4, tempo: 120, beats: 8, key: null, hits: true }
    const its = struck('Joy Ride', loop, { role: 'lead' }, { loop: facts })
    expect(inShort(await told(over, its))).toContain('clash')
  })

  it('is no reason to be silent about a bar that rings beside the key', async () => {
    const its = inShort(await told(inEbMinor('Take 15'), struck('Take 15', bar)))
    expect(its).toContain('clash')
  })
})

describe('a part that is only called a cymbal', () => {
  it('is read once, for as long as a change to the piece leaves its sound as it was', async () => {
    const names: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        names.push(name)
        return inline.run(name, input, run)
      },
    }
    const reads = (): number => names.filter((name) => name === 'read').length
    const [held, ride] = [new HeldRenders(), struck('Ride 4', bar)]
    const heardWith = async (level: number, tempo: number): Promise<void> => {
      const asked = inEbMinor('Ride 4')
      const parts = { ...(asked.parts as JsonObject), keys: { sound: 'tine-piano', level } }
      const piece = await pieceOf({ ...asked, tempo, parts }, ride)
      await partsHeard(await renderPiece(piece, { sliceMs: 0, held }), workers, {})
    }
    await heardWith(0, 90)
    expect(reads()).toBe(1)
    await heardWith(-6, 90)
    expect(reads()).toBe(1)
    // Its strokes lie closer in this one, so that its stretch is another.
    await heardWith(-6, 120)
    expect(reads()).toBe(2)
  })
})

describe('a cymbal of a kit', () => {
  const alone: PartSound = { ...sampled(), id: 'my-kit', name: 'My kit', role: 'drums' }
  const kit: PartSound = { ...alone, drums: { kick: 36, tom: 45, ride: 51, 'closed hat': 42 } }
  const [KICK, TOM, RIDE, HAT] = [36, 45, 51, 42]
  const strokes = (...all: readonly (readonly [note: number, atSec: number])[]): PlayedNote[] =>
    all.map(([note, atSec]) => ({ note, atSec }) as PlayedNote)
  const part = { sound: kit } as Parameters<typeof lessCymbals>[0]['part']
  /** The tones that are left of a kit, by their notes: each is heard for a second from half a second on. */
  const left = (tones: readonly number[], notes: PlayedNote[], sound = part): number[] => {
    const { tones: heard } = heardIn(
      tones.map((note, i) => [note, 1 + 4 * i, 2, { partials: 1 }]),
      'ear',
    )
    return lessCymbals({ part: sound, notes }, heard).map(({ note }) => Math.round(note))
  }

  it('leaves none of its tones, and all of those of other drums', () => {
    expect(left([98, 57], strokes([RIDE, 0.5], [TOM, 2.5]))).toEqual([57])
    expect(left([98, 57], strokes([HAT, 0.5], [RIDE, 2.5]))).toEqual([])
    // Another drum on the same beat may have rung as well, and a pitch that one has is its own.
    expect(left([98], strokes([KICK, 0.5], [RIDE, 0.5]))).toEqual([98])
    expect(left([57, 57], strokes([TOM, 0.5], [HAT, 2.5]))).toEqual([57, 57])
    // What lies a whole step beside the pitch of a tom is not the tom's, and a kick that came before has not rung.
    expect(left([59, 57], strokes([RIDE, 0.5], [TOM, 2.5]))).toEqual([57])
    expect(left([98], strokes([KICK, 0.2], [RIDE, 0.5]))).toEqual([])
  })

  it('is asked of a kit alone', () => {
    expect(left([98], strokes([RIDE, 0.5]), { ...part, sound: alone })).toEqual([98])
  })
})

describe('what is known to be a cymbal', () => {
  it('is as loud as it was, and has no tone', () => {
    const sides = thinnedTo(bar)
    const [heard, known] = [hearTones({ sides, struck: true }), hearTones({ sides, cymbal: true })]
    expect(heard.tones).not.toEqual([])
    expect(known.tones).toEqual([])
    expect(known.power).toHaveLength(heard.power.length)
    known.power.forEach((power, frame) => {
      expect(power).toBeCloseTo(heard.power[frame], 4)
    })
  })
})
