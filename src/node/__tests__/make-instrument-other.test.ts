// An instrument is asked for out of a recording that has something else in it than
// single notes: a chord, drums, drums over a bass, somebody who walks away. What
// that is comes first in the answer, with the call that makes something of it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import {
  dullNoise,
  dying,
  hertz,
  laid,
  noise,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { hat, kick, snare } from '../../library/instruments/__tests__/made-drums'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { type Attic, atticOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

/** Five strings that are held for eight seconds, the lowest struck last, and a foot that comes off the pedal at the end. */
const chord = (): Float32Array =>
  laid(8, [
    ...[52, 57, 60, 64].map(
      (key, i) => [0.01 + 0.012 * i, pluck({ key, db: -12, rings: 12 }, 7.9)] as const,
    ),
    [0.2, pluck({ key: 45, db: -8, rings: 12 }, 7.8)],
    [7.24, thump(120, 60, 0.2), 0.03],
  ])

/** The length of an eighth at 80 beats a minute, in seconds. */
const EIGHTH = 0.375

/** Two bars in which the kick rings on for as long as a bass does, with a tom, a snare and hats. */
function lowBeat(): Float32Array {
  const ring = 1.56
  const kick = laid(ring, [
    [0, shaped(tone(ring, hertz(36), [[1, 0.7]]), dying(ring))],
    [0, thump(180, hertz(36), 0.12), 0.5],
  ])
  const partials = [
    [1, 0.4],
    [1.5, 0.1],
  ] as const
  const tom = shaped(tone(ring, hertz(43), partials), dying(ring))
  const snare = laid(0.4, [
    [0, shaped(tone(0.4, hertz(60), [[1, 0.25]]), dying(0.4))],
    [0, tick(0.3, 0.44, 7)],
  ])
  const at: Readonly<Record<number, Float32Array>> = { 0: kick, 3: kick, 4: snare, 6: tom }
  const steps = Array.from({ length: 16 }, (_, step) => {
    const struck = at[step % 8]
    const hat = tick(0.07, 0.17, 20 + (step % 3))
    return [hat, ...(struck ? [struck] : [])].map((its) => [step * EIGHTH, its] as const)
  })
  return laid(16 * EIGHTH, steps.flat())
}

/** Two bars at 120 beats a minute with a snare on their second and fourth beats, or with something on them that rattles as one does and is so much softer. */
function backBeat(softerDb = 0): Float32Array {
  const [step, rattles] = [0.125, softer(snare(), softerDb)]
  const on = (every: number, first: number, sound: Float32Array) =>
    Array.from({ length: 32 / every }, (_, i) => [step * (first + every * i), sound] as const)
  return laid(4, [...on(8, 0, kick()), ...on(4, 2, hat()), ...on(8, 4, rattles)])
}

/** A set of drums that somebody strikes one after another, with a single stroke of the snare. They come as evenly as a beat, and by its sound it is taken for one. */
const oneByOne = (): Float32Array =>
  laid(
    4,
    [kick(), kick(), kick(), snare(), hat(), hat(), hat()].map((drum, i) => [0.5 * i, drum]),
  )

const softer = (sound: Float32Array, byDb: number): Float32Array =>
  sound.map((value) => value * 10 ** (-byDb / 20))

/** Drums over a bass that goes from one note to the next. */
function rehearsal(): Float32Array {
  const [step, long] = [0.25, 0.5]
  const partials = [
    [1, 0.35],
    [2, 0.18],
    [3, 0.1],
    [4, 0.05],
  ] as const
  const bass = [40, 43, 45, 47, 45, 43, 40, 38].map((key, i) => {
    const held = tone(long, hertz(key), partials)
    return [i * long, shaped(held, (at) => Math.min(1, at / 0.005, (long - at) / 0.03))] as const
  })
  const drums = Array.from({ length: 16 }, (_, i) => [
    [i * step, tick(0.05, 0.2, 20 + i)] as const,
    ...(i % 4 === 0 ? [[i * step, thump(160, 52, 0.25), 0.7] as const] : []),
    ...(i % 4 === 2 ? [[i * step, tick(0.2, 0.5, 7)] as const] : []),
  ])
  return laid(16 * step, [...bass, ...drums.flat()])
}

/** Four notes of a guitar, and a step on the floor after them. */
const walkedAway = (): Float32Array =>
  laid(5.1, [
    [0, noise(5.1, 0.0004, 4)],
    ...[67, 72, 69, 76].map((key, i) => [0.2 + i, pluck({ key, db: -4, rings: 4 }, 0.95)] as const),
    [4.3, thump(77, 55, 0.7), 0.05],
    [4.3, shaped(dullNoise(0.7, 0.9, 0.2, 9), (sec) => Math.exp(-sec / 0.05)), 0.05],
  ])

let attic: Attic

beforeAll(async () => {
  attic = await atticOf({
    'Takes/long chord.wav': chord,
    'Loops/Low Beat 80.wav': lowBeat,
    'Loops/Back Beat 120.wav': backBeat,
    'Loops/Rattle Beat 120.wav': () => backBeat(14),
    'Takes/rehearsal.wav': rehearsal,
    'Takes/one by one.wav': oneByOne,
    'Takes/walked away.wav': walkedAway,
  })
})
afterAll(() => attic.close())

/** Why nothing was made of a recording. */
async function whyNot(name: string, of: string): Promise<string> {
  const answer = await attic.call({ name, of })
  expect(answer.failed, answer.text).toBe(true)
  return answer.text
}

describe('no instrument', () => {
  it('comes of a chord that is held, and it is told as that and not by what is wrong with its strokes', async () => {
    expect(await whyNot('pad', 'long chord')).toBe(
      'Nothing was made: one thing is wrong.\n- of: several notes sound at once in "long chord". A recording of single notes, each with some time to ring, gives an instrument',
    )
  })

  it('comes of a loop of drums whose kick rings on as a note does, and the call that it is told makes a kit', async () => {
    const said = await whyNot('low machine', 'Low Beat 80')
    expect(said).toMatch(
      /- of: "Low Beat 80" is a drum loop, and "of" makes an instrument of notes\. [A-Z][a-z ]+s(?:(?:, | and )[a-z ]+s)* are heard in it, and the library has it as a beat at 80 beats a minute by its name\. A kit of what seems to be struck by itself in it .*\{.*\}$/,
    )
    const [kit] = /\{.*\}$/.exec(said) ?? []
    const sent = JSON.parse(kit ?? '') as JsonObject
    expect(sent.name).toBe('low machine')
    const answer = await attic.call({ ...sent, check: true })
    expect(answer.failed, answer.text).toBeUndefined()
    expect(answer.text).toMatch(
      /^"low machine" would be a kit of \d drums? out of (?:\d strokes of )?one recording/,
    )
  })

  it('comes of a loop with a snare in it, and the kit has none where no stroke surely is one', async () => {
    const kitOf = async (of: string) => {
      const said = await whyNot('back machine', of)
      const [, how, kit] = /struck by itself in it(.*?) (\{.*\})$/.exec(said) ?? []
      return { how, drums: Object.keys((JSON.parse(kit) as { drums: JsonObject }).drums) }
    }
    expect(await kitOf('Back Beat 120')).toEqual({
      how: ', where a hat struck with the snare stays in it, and a clap, a hand drum or a stick on the rim can be taken for one, is',
      drums: ['kick', 'snare', 'hat'],
    })
    // What rattles as a snare does and is far softer than the kick can be a shaker or a hand.
    expect(await kitOf('Rattle Beat 120')).toEqual({
      how: ' has no snare, since none could be told surely (one that you know of goes in with its "from" and "to"):',
      drums: ['kick', 'hat'],
    })
    // Nothing comes again where each drum is struck by itself, one after another, and that is no beat.
    expect(await whyNot('back machine', 'one by one')).toContain('the library has it as a beat')
    expect((await kitOf('one by one')).drums).toEqual(['kick', 'snare', 'hat'])
  })

  it('comes of drums over a bass, which is told as both', async () => {
    expect(await whyNot('bass', 'rehearsal')).toMatch(
      /- of: drums and notes sound at once in "rehearsal": [a-z, ]*kicks[a-z, ]* are heard over its notes\. A recording of single notes, each with some time to ring, gives an instrument\. /,
    )
  })
})

describe('a step after the last note', () => {
  it('is no key of an instrument, is told with its second, and is taken in by the call that is told', async () => {
    const { text, failed } = await attic.call({ name: 'attic guitar', of: 'walked away' })
    expect(failed, text).toBeUndefined()
    expect(text).toContain('- keys: G4, A4, C5, E5. ')
    const [, call] =
      /- weak: What is heard at 4\.3 s of "walked away" is taken for a noise and left out, since it lies 34 half steps under all others and is \d\d dB softer: (\{.*\}) takes it in all the same\.$/m.exec(
        text,
      ) ?? []
    const taken = await attic.call(JSON.parse(call ?? '') as JsonObject)
    expect(taken.failed, taken.text).toBeUndefined()
    expect(taken.text).toMatch(/A1.* is new/)
    expect(taken.data?.notes).toEqual({ A1: 1, G4: 1, A4: 1, C5: 1, E5: 1 })
  })
})
