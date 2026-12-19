// Whole pieces on the real devices: how loud each part comes out, what a change
// makes anew, and what is said on the way.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { measure } from '../../analysis'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { inline, type Workers } from '../jobs'
import { finish } from '../piece/finish'
import { HeldRenders } from '../piece/held'
import { mixOf } from '../piece/mix'
import { USUAL_MIX } from '../piece/read-mix'
import { type PieceProgress, type RenderedPiece, renderPiece } from '../piece/render'
import { placeOf, type Role } from '../piece/roles'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

// It does what it does, and when it is over can be asked.
vi.mock('../piece/finish', { spy: true })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const SONG: JsonObject = {
  tempo: 96,
  key: 'D minor',
  parts: {
    pad: { sound: 'chamber-strings', role: 'pad' },
    bass: { sound: 'string-bass' },
    drums: { sound: 'drum-kit' },
  },
  sections: {
    A: {
      bars: 2,
      chords: 'Dm9 | Bbmaj7',
      play: {
        pad: { follow: 'chords' },
        bass: 'D2:2 D2:2 | Bb1:2 Bb1:1 C2:1',
        drums: {
          steps: {
            kick: 'x.....x.x.......|x.....x.x.......',
            snare: '....x.......x...|....x.......x...',
          },
        },
      },
    },
  },
}

const changed = (change: JsonObject): JsonObject => applyChange(SONG, change) as JsonObject

/** The same with two spaces, and one part sent to one of them. */
const SPACIOUS = changed({
  parts: { pad: { send: { hall: -12 } } },
  spaces: { hall: 'hall-reverb', plate: 'plate-reverb' },
})

const loudness = ({ channels, sampleRate }: PlanarAudio): number =>
  measure(channels, sampleRate).integratedLufs ?? -Infinity

/** Some parts of a piece as they are in its mix, before the whole of it is finished. */
const only = ({ prepared, parts }: RenderedPiece, ...names: string[]): Promise<PlanarAudio> =>
  mixOf(
    prepared,
    parts.filter(({ part }) => names.includes(part.name)),
    { sliceMs: 0 },
  )

/** The calling thread, with how often it was asked for anything. */
function counting(): Workers & { asked: number } {
  const workers = {
    width: 1,
    asked: 0,
    run: ((...call) => {
      workers.asked += 1
      return inline.run(...call)
    }) as Workers['run'],
  }
  return workers
}

describe('how loud a piece is', () => {
  it('is what it asks for, under the peak it asks for', async () => {
    const { audio, ...said } = await renderPiece(await pieceOf(SONG), { sliceMs: 0 })
    const { integratedLufs, truePeakDbtp } = measure(audio.channels, audio.sampleRate)
    expect(Math.abs((integratedLufs ?? 0) - USUAL_MIX.loudness)).toBeLessThan(0.5)
    expect(truePeakDbtp).toBeLessThanOrEqual(-0.99)
    expect(said.loudness).toBeCloseTo(integratedLufs ?? 0, 1)
    expect(said.peak).toBeCloseTo(truePeakDbtp ?? 0, 1)
    expect(said.heldDb).toBeGreaterThan(0)
  })

  it('has every part where its role belongs', async () => {
    const made = await renderPiece(await pieceOf(SONG), { sliceMs: 0 })
    const places: Record<string, Role> = { pad: 'pad', bass: 'bass', drums: 'drums' }
    const [pad, bass, drums] = await Promise.all(
      Object.keys(places).map(async (name) => loudness(await only(made, name))),
    )
    expect(Math.abs(pad - drums - (placeOf('pad') - placeOf('drums')))).toBeLessThan(0.5)
    expect(Math.abs(bass - drums - (placeOf('bass') - placeOf('drums')))).toBeLessThan(0.5)
  })

  it('counts the level of a part from there', async () => {
    const made = await renderPiece(await pieceOf(SONG), { sliceMs: 0 })
    const quieter = changed({ parts: { pad: { level: -6 } } })
    const after = await renderPiece(await pieceOf(quieter), { sliceMs: 0 })
    const apart = async (of: RenderedPiece): Promise<number> =>
      loudness(await only(of, 'pad')) - loudness(await only(of, 'bass'))
    expect((await apart(after)) - (await apart(made))).toBeCloseTo(-6, 1)
  })

  it('has drums in four parts where one part of drums would be', async () => {
    const steps = {
      kick: 'x...x...|x...x...',
      snare: '....x...|....x...',
      'closed hat': 'x.x.x.x.|x.x.x.x.',
      shaker: '.x.x.x.x|.x.x.x.x',
    }
    const names = ['kick', 'snare', 'hats', 'shaker']
    const apart = await pieceOf({
      ...{ meter: '2/4', feel: STRICT },
      parts: {
        bass: 'string-bass',
        ...Object.fromEntries(names.map((name) => [name, { sound: 'drum-kit' }])),
      },
      sections: {
        A: {
          bars: 2,
          play: {
            bass: 'D2:2 | D2:2',
            ...Object.fromEntries(
              Object.entries(steps).map(([drum, row], index) => [
                names[index],
                { steps: { [drum]: row } },
              ]),
            ),
          },
        },
      },
    })
    const together = await pieceOf({
      ...{ meter: '2/4', feel: STRICT },
      parts: { bass: 'string-bass', drums: 'drum-kit' },
      sections: { A: { bars: 2, play: { bass: 'D2:2 | D2:2', drums: { steps } } } },
    })
    const over = async (piece: typeof apart, ...drums: string[]): Promise<number> => {
      const made = await renderPiece(piece, { sliceMs: 0 })
      return loudness(await only(made, ...drums)) - loudness(await only(made, 'bass'))
    }
    const difference = (await over(apart, ...names)) - (await over(together, 'drums'))
    expect(Math.abs(difference)).toBeLessThan(0.5)
  })
})

describe('a piece that is changed', () => {
  it('has only the parts made anew that sound different', async () => {
    const [held, workers] = [new HeldRenders(), counting()]
    const render = async (document: JsonObject): Promise<number> => {
      workers.asked = 0
      await renderPiece(await pieceOf(document), { held, workers, sliceMs: 0 })
      return workers.asked
    }
    expect(await render(SONG)).toBe(3)
    expect(await render(changed({ parts: { pad: { level: -4, pan: 0.2 } } }))).toBe(0)
    const note = { sections: { A: { play: { bass: 'D2:2 D2:2 | Bb1:2 Bb1:1 D2:1' } } } }
    expect(await render(changed(note))).toBe(1)
    // It is tried in the space it is sent to, which is knocked on. Nothing is made for the other.
    expect(await render(SPACIOUS)).toBe(2)
    // Sent there louder it is tried by what is held, and nobody knocks again.
    const more = applyChange(SPACIOUS, { parts: { pad: { send: { hall: -6 } } } }) as JsonObject
    expect(await render(more)).toBe(0)
  })

  it('is the same piece as one that is made from nothing', async () => {
    const held = new HeldRenders()
    const louder = await pieceOf(changed({ parts: { bass: { level: 2 } } }))
    await renderPiece(await pieceOf(SONG), { held, sliceMs: 0 })
    const after = await renderPiece(louder, { held, sliceMs: 0 })
    const alone = await renderPiece(louder, { sliceMs: 0 })
    expect(after.audio.channels).toEqual(alone.audio.channels)
  })
})

describe('a piece of which only the sound is wanted', () => {
  it('sounds the same, and nothing is tried of what its effects over the whole give back', async () => {
    const opening = changed({
      mix: { effects: ['filter'] },
      sections: { A: { moves: { 'mix.frequency': [400, 8000] } } },
    })
    const [held, workers] = [new HeldRenders(), counting()]
    const run = { held, workers, sliceMs: 0 }
    const sound = await renderPiece(await pieceOf(opening), { ...run, onlySound: true })
    // Its three parts are all that it is made of.
    expect(workers.asked).toBe(3)
    // Else the filter is heard as well, in more than one of the places that it comes by.
    const whole = await renderPiece(await pieceOf(opening), run)
    expect(workers.asked).toBeGreaterThan(4)
    expect(sound.audio.channels).toEqual(whole.audio.channels)
  })
})

describe('what is said of a render on the way', () => {
  it('goes from nothing to all of it, with the parts that are done', async () => {
    const told: PieceProgress[] = []
    await renderPiece(await pieceOf(SONG), { sliceMs: 1, onProgress: (each) => told.push(each) })
    const done = told.map((each) => each.done)
    expect(done).toEqual([...done].sort((a, b) => a - b))
    expect(done[0]).toBeGreaterThan(0)
    expect(done.at(-1)).toBeCloseTo(1, 6)
    expect(told.map(({ parts }) => parts).slice(0, 4)).toEqual([1, 2, 3, 3])
    expect(told.every(({ of }) => of === 3)).toBe(true)
  })

  it('is all of it once the whole is brought to its loudness, and not before', async () => {
    vi.mocked(finish).mockClear()
    const told: (readonly [isAll: boolean, isFinished: boolean])[] = []
    await renderPiece(await pieceOf(SONG), {
      sliceMs: 1,
      onProgress: ({ done }) => {
        const [finished] = vi.mocked(finish).mock.settledResults
        told.push([done > 1 - 1e-6, finished?.type === 'fulfilled'])
      },
    })
    expect(told.pop()).toEqual([true, true])
    expect(told.every(([isAll, isFinished]) => !isAll && !isFinished)).toBe(true)
  })

  it('comes to all of it as well where parts are tried in their spaces', async () => {
    const told: number[] = []
    const onProgress = ({ done }: PieceProgress): number => told.push(done)
    await renderPiece(await pieceOf(SPACIOUS), { sliceMs: 1, onProgress })
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBeCloseTo(1, 6)
  })

  it('never goes back where the spaces are knocked on after a part was tried in them', async () => {
    const told: number[] = []
    const onProgress = ({ done }: PieceProgress): number => told.push(done)
    // Twelve seconds of a part are tried at the most, so nothing else makes up for the knocks.
    const long = {
      tempo: 96,
      parts: { bass: { sound: 'string-bass', send: { hall: -12, plate: -12, echo: -12 } } },
      spaces: { hall: 'hall-reverb', plate: 'plate-reverb', echo: 'tape-echo' },
      sections: { A: { bars: 5, play: { bass: 'D2:4 | Bb1:4 | D2:4 | Bb1:4 | D2:4' } } },
    }
    await renderPiece(await pieceOf(long), { sliceMs: 1, onProgress })
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBeCloseTo(1, 6)
  })

  it('comes to all of it as well where the effects over the whole are tried in all that they come to', async () => {
    const told: number[] = []
    const onProgress = ({ done }: PieceProgress): number => told.push(done)
    const opening = changed({
      mix: { effects: ['filter'] },
      sections: { A: { moves: { 'mix.frequency': [400, 8000] } } },
    })
    await renderPiece(await pieceOf(opening), { sliceMs: 1, onProgress })
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBeCloseTo(1, 6)
  })

  it('is why it ended, when it was ended, and what was made is kept', async () => {
    const [held, workers] = [new HeldRenders(), counting()]
    const ending = new AbortController()
    const reason = new Error('the person went home')
    const render = renderPiece(await pieceOf(SONG), {
      ...{ held, workers, sliceMs: 0, signal: ending.signal },
      onProgress: ({ parts }) => {
        if (parts === 2) ending.abort(reason)
      },
    })
    await expect(render).rejects.toBe(reason)
    workers.asked = 0
    await renderPiece(await pieceOf(SONG), { held, workers, sliceMs: 0 })
    expect(workers.asked).toBe(1)
  })
})
