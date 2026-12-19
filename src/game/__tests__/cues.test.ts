import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { contextOf, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio } from '../game-audio'
import {
  decode,
  fileOf,
  gameOf,
  onset,
  peakDb,
  rehearsal,
  rmsDb,
  seenAs,
  shelf,
  together,
  tone,
  toneDb,
  WITHOUT_WORKLETS,
} from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('a cue', () => {
  it('is heard at its time, on its side, and from far away and behind a wall softer and darker', async () => {
    const thud = together(tone(300, 0.5, 0.2), tone(8000, 0.5, 0.2))
    const { at, render, audio, events } = await gameOf(
      5,
      { sounds: { thud: { placed: true, files: [fileOf('thud.wav', thud)] } } },
      { files: { 'thud.wav': thud } },
    )
    at(1, (game) => game.play('thud', { x: -1 }))
    at(2, (game) => game.play('thud', { x: 0 }))
    at(3, (game) => game.play('thud', { x: 0, distance: 16 }))
    at(4, (game) => game.play('thud', { x: 0, distance: 16, behind: true }))
    const [left, right] = await render()

    expect(onset(left, 0)).toBeGreaterThanOrEqual(1)
    // The stop of the render, a block of it, and what the ceiling holds back.
    expect(onset(left, 0)).toBeLessThan(1.006)
    // The edge of the picture is 0.6 of the way over: each side by the law of two channels.
    const turn = (0.4 * Math.PI) / 2
    const apart = 20 * Math.log10((1 + Math.cos(turn)) / Math.sin(turn))
    const of = (samples: Float32Array, hz: number, time: number): number =>
      toneDb(samples, hz, time + 0.05, time + 0.45)
    expect(of(left, 300, 1) - of(right, 300, 1)).toBeCloseTo(apart, 1)
    expect(of(left, 300, 2) - of(right, 300, 2)).toBeCloseTo(0, 2)

    const low = [2, 3, 4].map((time) => of(left, 300, time))
    const high = [2, 3, 4].map((time) => of(left, 8000, time))
    // Four doublings of the distance at 3.5 dB, and 3 dB more for the wall.
    expect(low[1] - low[0]).toBeCloseTo(-14, 1)
    expect(low[2] - low[0]).toBeCloseTo(-17, 1)
    // What a low-pass of two poles leaves of 8 kHz, at four fifths of the way from 16 to 5 kHz, and at 3.4.
    const left8k = (hz: number): number => {
      const warped = (f: number): number => Math.tan((Math.PI * f) / RATE)
      return -10 * Math.log10(1 + (warped(8000) / warped(hz)) ** 4)
    }
    expect(high[1] - high[0] + 14).toBeCloseTo(left8k(16000 * (5 / 16) ** 0.8), 0)
    expect(high[2] - high[0] + 17).toBeCloseTo(left8k(3400), 0)

    expect(audio.state().played).toEqual({ thud: 4 })
    expect(events.map(({ what, name }) => `${what} ${name}`)).toEqual(Array(4).fill('played thud'))
  })

  it('that comes again before its gap is over is dropped, and a game that begins again has no gaps', async () => {
    const bell = tone(500, 0.2, 0.3)
    const { at, render, audio, events } = await gameOf(
      4,
      { sounds: { bell: { gap: 10, files: [fileOf('bell.wav', bell)] } } },
      { files: { 'bell.wav': bell } },
    )
    at(0.5, (game) => game.play('bell'))
    at(1.5, (game) => game.play('bell'))
    at(2, (game) => game.reset())
    at(2.5, (game) => game.play('bell'))
    const [heard] = await render()
    expect(peakDb(heard, 0.5, 0.8)).toBeGreaterThan(-12)
    expect(peakDb(heard, 1.2, 2.49)).toBeLessThan(-90)
    expect(peakDb(heard, 2.5, 2.8)).toBeGreaterThan(-12)
    expect(audio.state().played).toEqual({ bell: 2 })
    expect(audio.state().dropped).toEqual({ bell: { gap: 1 } })
    expect(events.filter(({ what }) => what === 'dropped')).toEqual([
      expect.objectContaining({ name: 'bell', why: 'gap' }),
    ])
  })

  it('over the count of its sound has another make way, and one that has ended counts no more', async () => {
    const horn = tone(500, 2, 0.1)
    const { audio, at, render } = await gameOf(
      6,
      { sounds: { horn: { voices: 1, files: [fileOf('horn.wav', horn)] } } },
      { files: { 'horn.wav': horn } },
    )
    at(0.5, (game) => game.play('horn'))
    at(1.5, (game) => game.play('horn'))
    // A soft one would not take the place of one that is louder.
    at(2, (game) => game.play('horn', { strength: 0.1 }))
    at(4, (game) => game.play('horn', { strength: 0.1 }))
    const [heard] = await render()
    // The two would add up to twice as much.
    expect(toneDb(heard, 500, 1.6, 2.4)).toBeCloseTo(-20, 1)
    expect(toneDb(heard, 500, 4.1, 5.9)).toBeCloseTo(-20 + 20 * Math.log10(0.37), 1)
    expect(audio.state()).toMatchObject({ played: { horn: 3 }, dropped: { horn: { voices: 1 } } })
  })

  it('is as loud as its sound, its strength and the volumes of the game have it', async () => {
    const click = tone(500, 0.2, 0.2)
    const { at, render } = await gameOf(
      4,
      {
        sounds: { click: { level: -6, files: [fileOf('click.wav', click)] } },
        mix: { effects: 3 },
      },
      { files: { 'click.wav': click } },
    )
    at(0.5, (game) => game.play('click'))
    at(1.5, (game) => game.play('click', { strength: 0 }))
    at(2, (game) => game.play('click', { strength: 0.5 }))
    at(2.5, (game) => game.volume('effects', 0.5))
    at(3.2, (game) => game.play('click'))
    const [heard] = await render()
    const levels = [0.5, 2, 3.2].map((time) => toneDb(heard, 500, time + 0.03, time + 0.17))
    expect(levels[0]).toBeCloseTo(20 * Math.log10(0.2) - 6 + 3, 1)
    // Of no strength at all there is nothing. Half of it is heard at 0.3 and half of the rest.
    expect(peakDb(heard, 1.5, 1.8)).toBeLessThan(-90)
    expect(levels[1] - levels[0]).toBeCloseTo(20 * Math.log10(0.65), 1)
    expect(levels[2] - levels[0]).toBeCloseTo(20 * Math.log10(0.25), 1)
  })

  it('is as many dB softer or louder as the game says beside it', async () => {
    const click = tone(500, 0.2, 0.1)
    const { at, render } = await gameOf(
      3,
      { sounds: { click: { level: -6, files: [fileOf('click.wav', click)] } } },
      { files: { 'click.wav': click } },
    )
    at(0.5, (game) => game.play('click'))
    at(1.5, (game) => game.play('click', { level: -24 }))
    at(2.5, (game) => game.play('click', { level: 6, strength: 0.5 }))
    const [heard] = await render()
    const levels = [0.5, 1.5, 2.5].map((time) => toneDb(heard, 500, time + 0.03, time + 0.17))
    expect(levels[1] - levels[0]).toBeCloseTo(-24, 1)
    expect(levels[2] - levels[0]).toBeCloseTo(6 + 20 * Math.log10(0.65), 1)
  })

  it('that could not be made takes no place from those that come after it', async () => {
    const click = tone(500, 0.2, 0.2)
    const context = contextOf(RATE, { decode })
    let breaks = true
    const seen = seenAs(context, {
      ...WITHOUT_WORKLETS,
      createBufferSource() {
        // So a browser answers a game that hands in a word where a number is to be.
        if (breaks) throw new TypeError('the value is not finite')
        return context.createBufferSource()
      },
    })
    const audio = createGameAudio({
      bank: {
        format: 1,
        sounds: { click: { gap: 0, voices: 1, files: [fileOf('click.wav', click)] } },
      },
      context: () => seen,
      clock: rehearsal(context).clock,
      load: shelf({ 'click.wav': [click] }).load,
    })
    await audio.prepare()
    audio.wake()
    audio.play('click')
    expect(audio.state().missing.join()).toMatch(/the value is not finite/)
    breaks = false
    // A soft one does not take the place of one that is louder, where there is one.
    audio.play('click', { strength: 0.5 })
    expect(audio.state().dropped).toEqual({})
    expect(audio.state().played).toEqual({ click: 1 })
  })

  it('is one of those of its variations that are there', async () => {
    const there = tone(700, 0.2, 0.2)
    const { audio, at, render } = await gameOf(
      3,
      { sounds: { knock: { files: ['gone.wav', 'b.wav'].map((url) => fileOf(url, there)) } } },
      { files: { 'b.wav': there } },
    )
    const times = [0.5, 1, 1.5, 2]
    for (const time of times) at(time, (game) => game.play('knock'))
    const [heard] = await render()
    for (const time of times) {
      expect(toneDb(heard, 700, time + 0.02, time + 0.18)).toBeCloseTo(-14, 0)
    }
    expect(audio.state()).toMatchObject({ played: { knock: 4 }, dropped: {} })
  })

  it('over its count takes the place of the one that is heard least from where it is', async () => {
    const horn = tone(500, 2, 0.1)
    const { at, render } = await gameOf(
      3,
      { sounds: { horn: { placed: true, voices: 2, files: [fileOf('horn.wav', horn)] } } },
      { files: { 'horn.wav': horn } },
    )
    at(0.5, (game) => game.play('horn', { x: -1 }))
    at(0.6, (game) => game.play('horn', { x: 1, distance: 16 }))
    at(1, (game) => game.play('horn', { x: 0 }))
    const [left, right] = await render()
    // The near one on the left goes on, and the new one is in the middle: each side by the law of two channels.
    const turn = (0.4 * Math.PI) / 2
    const sides = 20 * Math.log10((2 + Math.cos(turn)) / (1 + Math.sin(turn)))
    expect(rmsDb(left, 1.2, 2.4) - rmsDb(right, 1.2, 2.4)).toBeCloseTo(sides, 0)
  })

  it('that sounds stays in memory, however much is asked for beside it', async () => {
    const names = Array.from({ length: 8 }, (_, i) => `other${i}`)
    const [long, short] = [tone(300, 3, 0.05), tone(900, 1, 0.01)]
    const { load, asked } = shelf({
      'bell.wav': [long],
      ...Object.fromEntries(names.map((name) => [`${name}.wav`, [short]])),
    })
    const { audio, at, render } = await gameOf(
      4,
      {
        sounds: {
          bell: { files: [fileOf('bell.wav', long)] },
          ...Object.fromEntries(
            names.map((name) => [name, { files: [fileOf(`${name}.wav`, short)] }]),
          ),
        },
      },
      // There is room for it and for two of the others.
      { load, names: { sounds: ['bell'] }, budgetBytes: (long.length + 2 * short.length) * 4 },
    )
    at(0.5, (game) => game.play('bell'))
    names.forEach((name, i) => at(1 + i / 5, (game) => game.play(name)))
    at(3, (game) => game.play('bell'))
    await render()
    expect([...asked].sort()).toEqual(['bell.wav', ...names.map((name) => `${name}.wav`)])
    expect(audio.state().played.bell).toBe(2)
  })
})

describe('a held sound', () => {
  it('goes round with no gap, follows, and is gone within two seconds of the last word of it', async () => {
    // 132 turns of 440 Hz: its end meets its beginning.
    const hum = tone(440, 0.3, 0.2)
    const { at, render, audio, events } = await gameOf(
      10,
      { sounds: { hum: { held: true, placed: true, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    for (let time = 0.5; time <= 7; time += 0.5) {
      const where = time < 4 ? { x: 0, distance: 1 } : { x: 1, distance: 16 }
      at(time, (game) => game.hold('hum', 'engine', where))
    }
    const [left, right] = await render()

    const steady = Array.from({ length: 50 }, (_, i) => rmsDb(left, 3 + i * 0.02, 3.02 + i * 0.02))
    // It comes in on a curve of 0.35 s, so after seven of them it is as good as there.
    expect(Math.max(...steady) - Math.min(...steady)).toBeLessThan(0.2)
    expect(steady[25]).toBeCloseTo(20 * Math.log10(0.2 / Math.SQRT2), 0)
    expect(rmsDb(left, 0.5, 0.6)).toBeLessThan(steady[25] - 10)

    const turn = (0.4 * Math.PI) / 2
    const [near, far] = [Math.sin(turn), 1 + Math.cos(turn)].map((gain) => 20 * Math.log10(gain))
    expect(rmsDb(left, 6.8, 7) - steady[25]).toBeCloseTo(near - 14, 0)
    expect(rmsDb(right, 6.8, 7) - steady[25]).toBeCloseTo(far - 14, 0)
    // The last word of it came at 7.
    expect(peakDb(left, 8.2, 8.5)).toBeGreaterThan(-60)
    expect(peakDb(left, 9, 10)).toBeLessThan(-90)
    expect(audio.state().played).toEqual({ hum: 1 })
    expect(events.map(({ what }) => what)).toEqual(['played', 'held', 'let go'])
  })

  it('ends when the game lets it go', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { at, render } = await gameOf(
      3,
      { sounds: { hum: { held: true, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    at(0.5, (game) => game.hold('hum', 'engine'))
    at(1.5, (game) => game.letGo('hum', 'engine'))
    const [heard] = await render()
    expect(peakDb(heard, 1.4, 1.5)).toBeGreaterThan(-20)
    expect(peakDb(heard, 1.85, 3)).toBeLessThan(-90)
  })

  it('ends by what its id is written as, whatever a game without types holds it by', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { audio, at, render } = await gameOf(
      6,
      { sounds: { hum: { held: true, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    const ids = [() => undefined, () => Number.NaN, () => ({ of: 'the engine' }), () => 7]
    const each = (act: (id: string) => void): void => {
      for (const idOf of ids) act(idOf() as unknown as string)
    }
    at(0.5, (game) => each((id) => game.hold('hum', id)))
    // The same thing by the word for its number.
    at(1, (game) => game.hold('hum', '7'))
    at(1.5, (game) => each((id) => game.letGo('hum', id)))
    // No word of these comes any more.
    at(3, (game) => each((id) => game.hold('hum', id)))
    const [heard] = await render()
    expect(peakDb(heard, 1.4, 1.5)).toBeGreaterThan(-20)
    expect(peakDb(heard, 1.9, 3)).toBeLessThan(-90)
    expect(peakDb(heard, 4, 4.5)).toBeGreaterThan(-20)
    expect(peakDb(heard, 5, 6)).toBeLessThan(-90)
    expect(audio.state().played).toEqual({ hum: 8 })
  })

  it('that has no place is told of once, and comes when there is one', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { audio, at, render, events } = await gameOf(
      5.5,
      { sounds: { hum: { held: true, voices: 1, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    // Every word of the weak one comes a moment after one of the strong one.
    for (const time of [0.5, 1, 1.5, 2, 3.5, 4]) at(time, (game) => game.hold('hum', 'strong'))
    for (let time = 0.75; time < 5; time += 0.5) {
      at(time, (game) => game.hold('hum', 'weak', { strength: 0.2 }))
    }
    at(2.1, (game) => game.letGo('hum', 'strong'))
    at(4.1, (game) => game.letGo('hum', 'strong'))
    await render()
    expect(events.map(({ what }) => what)).toEqual([
      ...['played', 'held', 'dropped', 'let go'],
      // The weak one has the place from 2.25 on, until the strong one takes it at 3.5.
      ...['played', 'held', 'let go'],
      ...['played', 'held', 'let go'],
      ...['played', 'held'],
    ])
    expect(audio.state()).toMatchObject({ played: { hum: 4 }, dropped: { hum: { voices: 1 } } })
  })

  it('that went away is the one that makes way for another', async () => {
    const hum = tone(440, 0.3, 0.1)
    const { at, render } = await gameOf(
      6,
      { sounds: { hum: { held: true, placed: true, voices: 2, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    for (let time = 0.5; time < 6; time += 0.5) {
      at(time, (game) => {
        // It is the louder of the two until it is far off.
        game.hold('hum', 'goes', { x: -1, distance: time < 2 ? 1 : 16 })
        game.hold('hum', 'stays', { x: 1, strength: 0.5 })
        if (time >= 4) game.hold('hum', 'comes', { x: 0 })
      })
    }
    const [left, right] = await render()
    expect(rmsDb(left, 1.5, 2) - rmsDb(right, 1.5, 2)).toBeGreaterThan(2)
    // Two are left: one in the middle and one on the right.
    expect(rmsDb(right, 5.5, 6) - rmsDb(left, 5.5, 6)).toBeGreaterThan(2)
  })

  it('that nobody could hear comes when they can, and was not dropped', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { audio, at, render, events } = await gameOf(
      4,
      { sounds: { hum: { held: true, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    at(0.5, (game) => game.mute(true))
    for (let time = 0.6; time < 4; time += 0.5) at(time, (game) => game.hold('hum', 'engine'))
    at(2, (game) => game.mute(false))
    const [heard] = await render()
    expect(peakDb(heard, 0, 2)).toBeLessThan(-90)
    expect(peakDb(heard, 3.5, 4)).toBeGreaterThan(-20)
    expect(events.map(({ what }) => what)).toEqual(['played', 'held'])
    expect(audio.state().dropped).toEqual({})
  })

  it('that comes back while it still dies away is the one the game lets go after that', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { at, render, events } = await gameOf(
      5,
      { sounds: { hum: { held: true, voices: 1, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    at(0.5, (game) => game.hold('hum', 'engine', { strength: 0.1 }))
    // It stops, and starts again before it was gone. There is a place for one.
    at(1, (game) => game.hold('hum', 'engine', { strength: 0 }))
    for (let time = 1.1; time < 3; time += 0.5) at(time, (game) => game.hold('hum', 'engine'))
    at(3, (game) => game.letGo('hum', 'engine'))
    const [heard] = await render()
    expect(peakDb(heard, 2.5, 3)).toBeGreaterThan(-20)
    expect(peakDb(heard, 3.35, 5)).toBeLessThan(-90)
    const once = ['played', 'held', 'let go']
    expect(events.map(({ what }) => what)).toEqual([...once, ...once])
  })

  it('goes as far down as its level is said, where the least strength is still heard', async () => {
    const hum = tone(440, 0.3, 0.2)
    const { at, render, events } = await gameOf(
      14,
      { sounds: { hum: { held: true, files: [fileOf('hum.wav', hum)] } } },
      { files: { 'hum.wav': hum } },
    )
    const word = (time: number) =>
      time < 4 ? {} : time < 9 ? { strength: 0.01 } : { strength: 1, level: -40 }
    for (let time = 0; time < 14; time += 0.5) {
      at(time, (game) => game.hold('hum', 'fire', word(time)))
    }
    const [heard] = await render()
    const [full, weak, low] = [3, 8, 13].map((time) => rmsDb(heard, time, time + 1))
    expect(weak - full).toBeCloseTo(-10.2, 0)
    expect(low - full).toBeCloseTo(-40, 0)
    // It was one voice all the way.
    expect(events.map(({ what }) => what)).toEqual(['played', 'held'])
  })

  it('does not go round in step with another of its name', async () => {
    const tick = new Float32Array(RATE)
    tick.fill(0.5, 0, 48)
    const beganAt = async (id: string): Promise<number> => {
      const { at, render } = await gameOf(
        5,
        { sounds: { tick: { held: true, files: [fileOf('tick.wav', tick)] } } },
        { files: { 'tick.wav': tick } },
      )
      for (let time = 0.5; time < 5; time += 0.5) at(time, (game) => game.hold('tick', id))
      const [heard] = await render()
      return onset(heard, 3) % 1
    }
    const [first, second] = [await beganAt('one'), await beganAt('two')]
    expect(Math.abs(first - second)).toBeGreaterThan(0.01)
    // And each begins there every time.
    expect(await beganAt('one')).toBe(first)
  })
})
