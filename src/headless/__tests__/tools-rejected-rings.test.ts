// A piano of a person's own whose recordings stop while they still sound, and
// which was turned down once, under whichever of its names. A piece that names
// it is told so and plays it, and one that asks in words gets the next one. In
// both a key that is held rings on past the end of its recording, and the
// workers of the host make what it rings on with.

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noteFrequency } from '../../dsp/note-frequency'
import { RATE, struck } from '../../library/ringing/__tests__/strings'
import { inline, type Workers } from '../jobs'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { answerOf, instrumentIn, type Said, say } from './rejections-support'
import { readAssetsFromSource } from './support'
import { type Filed, filed, hostOf, libraryOf } from './tools-support'

// Strings of some seconds are made and heard here, and pieces are rendered.
vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

// --- Two pianos ---------------------------------------------------------------------------------

/** A key is recorded for this long, and held for more than twice as long. */
const [RECORDED_SEC, HELD_SEC] = [2.5, 6]
const NOTES = { C3: 48, G3: 55, C4: 60, G4: 67 }
/** A string that is struck, which dies by some 6 dB a second. */
const stringOf = (note: number, seconds: number, duller: number): PlanarAudio => ({
  channels: struck({ hz: noteFrequency(note), seconds, partials: 8, duller }).slice(0, 1),
  sampleRate: RATE,
})
const recorded = (folder: string, name: string, duller: number): Filed[] =>
  Object.entries(NOTES).map(([note, pitch]) =>
    filed(`${folder}/${name} ${note}.wav`, stringOf(pitch, RECORDED_SEC, duller)),
  )
const GRAND = recorded('Old Hall', 'Grand Piano', 1)
const UPRIGHT = recorded('Kitchen', 'Upright Piano', 3)

/** A host with those pianos, on which a person said this, and what its workers were asked for. */
async function after(said: Said, pianos: readonly Filed[] = GRAND) {
  const library = libraryOf({ '/home/me/Samples': pianos })
  const jobs: string[] = []
  const workers: Workers = {
    width: 1,
    run: (name, input, how) => {
      jobs.push(name)
      return inline.run(name, input, how)
    },
  }
  const host = hostOf({ library, workers })
  await say(host, said)
  return { host, library, jobs }
}

/** What is told of a piece that holds one key of this for six seconds, and how it came out. */
async function held(host: ToolHost, sound: string) {
  const piece: JsonObject = {
    ...{ title: 'One key', tempo: 60, feel: { loose: 0, touch: 0, shape: 0 } },
    parts: { keys: { sound } },
    sections: { A: { bars: 2, play: { keys: `C4:${HELD_SEC} r:2` } } },
    mix: { loudness: -30 },
  }
  const text = await answerOf(makeMusic, { piece }, host)
  const [audio] = await host.works.audio('one-key@1')
  return { text, audio }
}

/** How far a sound falls from its second second to the one that begins three and a half later, in dB. */
function fallOf({ channels: [sound], sampleRate }: PlanarAudio): number {
  const powerIn = (from: number): number =>
    sound
      .subarray(from * sampleRate, (from + 1) * sampleRate)
      .reduce((sum, value) => sum + value ** 2, 1e-12)
  return 10 * Math.log10(powerIn(1) / powerIn(4.5))
}

/**
 * One that stopped with its recording would be silent by then, over 80 dB down.
 * What rings on by itself begins to die as fast as the string did and goes on
 * ever slower, so it falls less than that string and more than half as far.
 */
function expectToRing(audio: PlanarAudio, duller: number): void {
  const own = fallOf(stringOf(NOTES.C4, HELD_SEC, duller))
  expect(fallOf(audio)).toBeGreaterThan(own / 2)
  expect(fallOf(audio)).toBeLessThan(own)
}

// --- What comes of it ---------------------------------------------------------------------------

describe('a piano of recordings that stop while they sound, which was turned down', () => {
  it.each<readonly [under: string, said: Said, was: string]>([
    ['its folder', { reject: ['Old Hall'], whole: 'folder' }, 'with the folder "Old Hall" '],
    ['its name', { reject: ['Grand Piano'] }, ''],
    ['the name of one of its keys', { reject: ['Grand Piano C4'], whole: 'instrument' }, ''],
  ])('is told of under %s, and rings on', async (_, said, was) => {
    const { host, library, jobs } = await after({ ...said, said: 'too far away' })
    const grand = await instrumentIn(library, 'Grand Piano')
    const { text, audio } = await held(host, grand)
    expect(text).toContain(
      `it is played all the same:\n- parts.keys.sound: ${grand} "Grand Piano" was rejected ${was}("too far away")\n`,
    )
    expectToRing(audio, 1)
    expect(jobs).toContain('ring')
  })

  it('leaves its place to the next one where a piece asks in words, and that rings on as well', async () => {
    const { host, library, jobs } = await after(
      { reject: ['Old Hall'], whole: 'folder', said: 'too far away' },
      [...GRAND, ...UPRIGHT],
    )
    const upright = await instrumentIn(library, 'Upright Piano')
    const { text, audio } = await held(host, 'piano')
    expect(text).not.toContain('played all the same')
    expect(text).toContain(`\nkeys | ${upright} |`)
    expectToRing(audio, 3)
    expect(jobs).toContain('ring')
  })
})
