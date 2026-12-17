import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { asAudioContext } from '../../headless/context'
import { contextOf, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio } from '../game-audio'
import { type BankMusic, type GameEvent, type MakePlayer } from '../types'
import { device, humming, partOf } from './music-support'
import { encoded, fileOf, gameOf, onset, peakDb, rehearsal, shelf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A key that is down for nearly a whole phrase of two seconds. */
const held = (note: number) => [{ at: 0, seconds: 1.8, note, velocity: 1 }]

const [A3, E4, B4] = [57, 64, 71]
const HZ = { [A3]: 220, [E4]: 329.63, [B4]: 493.88 }

/** Three parts: one that is always there, one for danger, and one that is louder by a dial. */
const NOTES: BankMusic = {
  live: true,
  layers: { alarm: { parts: ['high'], when: { danger: 0.5 } } },
  parts: {
    low: partOf(),
    high: partOf(),
    near: partOf({ turns: [{ dial: 'close', param: 'volume', from: -40, to: -12 }] }),
  },
  phrases: [{ section: 'A', seconds: 2, notes: { low: held(A3), high: held(E4), near: held(B4) } }],
}

/**
 * A phrase of two seconds of a steady tone, which rings on for half a second.
 * What comes next rises as that falls, so that the two together are the tone.
 */
const ringing = (): Float32Array => {
  const tail = 0.5 * RATE
  const steady = tone(330, 2.5, 0.1)
  return steady.map((sample, i) => sample * Math.min(1, i / tail, (steady.length - i) / tail))
}

/** A piece in two phrases, and a layer over the first. */
const FILES = {
  'a.wav': ringing(),
  'b.wav': ringing(),
  'more.wav': tone(1000, 2, 0.1),
  'sting.wav': tone(1500, 1, 0.1),
}
const BAKED: BankMusic = {
  layers: { more: { when: { danger: 0.5 } } },
  phrases: [
    {
      section: 'A',
      seconds: 2,
      files: {
        main: fileOf('a.wav', FILES['a.wav']),
        more: fileOf('more.wav', FILES['more.wav']),
      },
    },
    { section: 'B', seconds: 2, files: { main: fileOf('b.wav', FILES['b.wav']) } },
  ],
}

const told = (what: GameEvent['what'], events: readonly GameEvent[]): [string, string][] =>
  events.filter((each) => each.what === what).map(({ name, at }) => [name, at.toFixed(2)])
const begins = (events: readonly GameEvent[]): [string, string][] => told('music', events)

describe('music from notes', () => {
  it('changes where its phrase ends, loses a layer with its dial, and has a control turned by one', async () => {
    const { audio, at, render, events } = await gameOf(
      11,
      { dials: { danger: 1, close: 0 }, music: { calm: NOTES, brought: { player: 'hum' } } },
      { names: { music: ['calm', 'brought'] }, device, players: { hum: humming() } },
    )
    audio.music('calm')
    // The phrases begin at 0.05, 2.05, 4.05 and 6.05.
    at(2.1, (game) => game.dial('danger', 0))
    at(2.1, (game) => game.dial('close', 1))
    at(5, () => {
      const { playing, wished, section, layers } = audio.state().music
      expect({ playing, wished, section, layers }).toEqual({
        ...{ playing: 'calm', wished: 'calm', section: 'A', layers: [] },
      })
    })
    at(5.1, (game) => game.music('brought'))
    const [heard] = await render()

    const of = (note: number, phrase: number): number =>
      toneDb(heard, HZ[note], 0.05 + 2 * phrase + 1, 0.05 + 2 * phrase + 1.7)
    expect([0, 1].map((phrase) => of(E4, phrase) > -25)).toEqual([true, true])
    expect(of(E4, 2)).toBeLessThan(-60)
    for (const phrase of [0, 1, 2]) expect(of(A3, phrase)).toBeGreaterThan(-25)
    // The dial reads 0 in the first phrase, and 0.95 or more in the third, three seconds after it was turned.
    expect(of(B4, 2) - of(B4, 0)).toBeGreaterThan(0.95 * 28 - 0.5)
    expect(of(B4, 2) - of(B4, 0)).toBeLessThan(28.5)

    // The wish holds from 5.1 on, so it counts by 5.9, and the phrase ends at 6.05. The gap is 1.2 s.
    expect(begins(events)).toEqual([
      ['calm', '0.05'],
      ['brought', '7.25'],
    ])
    expect(peakDb(heard, 6.2, 7.25)).toBeLessThan(-60)
    expect(toneDb(heard, 660, 9.5, 10.5)).toBeGreaterThan(-3)
    expect(events.filter(({ what }) => what.startsWith('layer')).map(({ what }) => what)).toEqual([
      'layer in',
      'layer out',
    ])
  })

  it('with no instruments to play it is missing, and the rest of the game is heard', async () => {
    const { audio, at, render } = await gameOf(
      3,
      {
        music: { calm: NOTES },
        sounds: { more: { files: [fileOf('more.wav', FILES['more.wav'])] } },
      },
      { files: FILES },
    )
    audio.music('calm')
    at(1, (game) => game.play('more'))
    const [heard] = await render()
    expect(toneDb(heard, 1000, 1.1, 2)).toBeGreaterThan(-22)
    expect(audio.state().music).toMatchObject({ playing: null, wished: 'calm' })
    expect(audio.state().missing.join('\n')).toMatch(/the music "calm" cannot be played.*fm-bass/i)
  })
})

describe('music from files', () => {
  const bank = { dials: { danger: 0, close: 0 }, music: { calm: BAKED, notes: NOTES } }

  it('goes by the same dials and the same wishes, and gives way to notes in the same way', async () => {
    const { audio, at, render, events } = await gameOf(12, bank, {
      files: FILES,
      names: { music: ['calm', 'notes'] },
      device,
    })
    audio.music('calm')
    at(1, (game) => game.dial('danger', 1))
    at(6.5, (game) => game.music('notes'))
    const [heard] = await render()
    // It has a file for the layer in its first phrase alone, which comes round again at 4.05. The dial passed
    // the mark after that phrase had begun.
    expect(toneDb(heard, 1000, 1.2, 2)).toBeLessThan(-60)
    expect(toneDb(heard, 1000, 5.6, 6)).toBeGreaterThan(-22)
    // The seam at 2.05 is not heard. It has come in on a curve of 0.6 s by then.
    const level = (from: number): number => toneDb(heard, 330, from, from + 0.1)
    for (const time of [4.2, 5, 6, 6.1, 7.5]) expect(level(time)).toBeCloseTo(-20, 0)
    expect(begins(events)).toEqual([
      ['calm', '0.05'],
      // It counts by 7.3, its phrase ends at 8.05, and the gap is over at 9.25.
      ['notes', '9.25'],
    ])
    // What rings on over the end of its last phrase goes with it.
    expect(peakDb(heard, 8.8, 9.2)).toBeLessThan(-45)
    expect(toneDb(heard, HZ[A3], 10.2, 11)).toBeGreaterThan(-25)
    expect(toneDb(heard, HZ[E4], 10.2, 11)).toBeGreaterThan(-25)
  })

  it('keeps on when a wish goes back, and goes when nothing is wished for', async () => {
    const { audio, at, render, events } = await gameOf(9, bank, {
      files: FILES,
      names: { music: ['calm', 'notes'] },
      device,
    })
    audio.music('calm')
    at(2.2, (game) => game.music('notes'))
    at(2.8, (game) => game.music('calm'))
    at(4.5, (game) => game.music(null))
    at(5.5, () => expect(audio.state().music).toMatchObject({ playing: 'calm', wished: null }))
    const [heard] = await render()
    expect(begins(events)).toEqual([['calm', '0.05']])
    // Nothing begins after it, so its end is told by itself: where the phrase ends that began at 4.05.
    expect(told('music over', events)).toEqual([['calm', '6.05']])
    expect(toneDb(heard, 330, 5, 6)).toBeCloseTo(-20, 0)
    expect(peakDb(heard, 8.5, 9)).toBeLessThan(-50)
    expect(audio.state().music).toMatchObject({ playing: null, wished: null, layers: [] })
  })

  it('waits until there is something of it to be heard, and what plays goes on until then', async () => {
    const { load } = shelf({ 'a.wav': [FILES['a.wav']], 'b.wav': [FILES['b.wav']] })
    let arrive = (): void => {}
    const late = new Promise<ArrayBuffer>((resolve) => {
      arrive = () => resolve(encoded(tone(700, 2, 0.1)))
    })
    const { audio, at, render, events } = await gameOf(
      10,
      {
        music: {
          calm: BAKED,
          other: {
            phrases: [
              { section: 'A', seconds: 2, files: { main: fileOf('late.wav', tone(700, 2)) } },
            ],
          },
        },
      },
      { names: { music: ['calm'] }, load: (url) => (url === 'late.wav' ? late : load(url)) },
    )
    audio.music('calm')
    at(1, (game) => game.music('other'))
    at(5, () => arrive())
    const [heard] = await render()
    for (const time of [3, 4.3, 5, 5.5]) {
      expect(toneDb(heard, 330, time, time + 0.4)).toBeCloseTo(-20, 0)
    }
    // It is there at 5, counts by 5.9, and the phrase ends at 6.05.
    expect(begins(events)).toEqual([
      ['calm', '0.05'],
      ['other', '7.25'],
    ])
    expect(toneDb(heard, 700, 9.5, 10)).toBeCloseTo(-20, 0)
  })

  it('is as loud as it is set, and fades where it ends, whatever still rings', async () => {
    const long = tone(330, 8, 0.1)
    const { audio, at, render } = await gameOf(
      7,
      {
        music: {
          calm: {
            level: -6,
            phrases: [{ section: 'A', seconds: 4, files: { main: fileOf('l.wav', long) } }],
          },
        },
      },
      { files: { 'l.wav': long }, names: { music: ['calm'] } },
    )
    audio.music('calm')
    at(1, (game) => game.music(null))
    const [heard] = await render()
    expect(toneDb(heard, 330, 3.5, 4)).toBeCloseTo(-26, 0)
    // It ends at 4.05, and a second later there is a ninth of it left.
    expect(toneDb(heard, 330, 5, 5.1)).toBeCloseTo(-26 + 20 * Math.log10(Math.exp(-1 / 0.45)), 0)
    expect(toneDb(heard, 330, 6.5, 7)).toBeLessThan(-70)
  })

  it('steps back for a sting by as much as it says, and goes on where it would have been', async () => {
    const { audio, at, render, events } = await gameOf(
      8,
      {
        ...bank,
        stings: { found: { under: 12, files: [fileOf('sting.wav', FILES['sting.wav'])] } },
      },
      { files: FILES },
    )
    audio.music('calm')
    at(4, (game) => game.sting('found'))
    at(4.5, () => expect(audio.state().music).toMatchObject({ playing: 'calm', sting: 'found' }))
    const [heard] = await render()
    expect(toneDb(heard, 1500, 4.1, 5)).toBeCloseTo(-20, 0)
    const before = toneDb(heard, 330, 3.5, 4)
    expect(toneDb(heard, 330, 4.6, 5) - before).toBeCloseTo(-12, 0)
    expect(toneDb(heard, 330, 7.6, 8) - before).toBeCloseTo(0, 0)
    expect(events.find(({ what }) => what === 'sting')).toMatchObject({ name: 'found' })
    expect(audio.state()).toMatchObject({ played: { found: 1 }, music: { sting: null } })
  })
})

describe('a player the game brings', () => {
  it('that fails is taken out and said, and the next piece comes', async () => {
    const broken: MakePlayer = () => ({
      begin: () => {},
      phraseEnd: () => null,
      end: () => {},
      dispose: () => {},
      schedule(until: number) {
        if (until > 2) throw new Error('it lost count')
      },
    })
    const { audio, at, render } = await gameOf(
      7,
      { music: { odd: { player: 'broken' }, calm: BAKED } },
      { files: FILES, names: { music: ['odd', 'calm'] }, players: { broken } },
    )
    audio.music('odd')
    at(0.5, () => expect(audio.state().music.playing).toBe('odd'))
    at(2, () => expect(audio.state().music).toMatchObject({ playing: null, wished: 'odd' }))
    at(3, (game) => game.music('calm'))
    const [heard] = await render()
    expect(toneDb(heard, 330, 6, 7)).toBeCloseTo(-20, 0)
    expect(audio.state().missing.join('\n')).toMatch(/"odd" cannot be played: it lost count/)
  })

  it('that could not be made is asked for again half a minute later', async () => {
    let tries = 0
    const own: MakePlayer = (stage) => {
      tries += 1
      if (tries === 1) throw new Error('it has no strings')
      return humming()(stage)
    }
    const { audio, at, render } = await gameOf(
      33,
      { music: { own: { player: 'own' } } },
      { names: { music: ['own'] }, players: { own }, worklets: false },
    )
    audio.music('own')
    at(29, () => {
      expect(audio.state().music.playing).toBeNull()
      expect(audio.state().missing.join()).toMatch(/it has no strings/)
    })
    await render()
    expect(tries).toBe(2)
    expect(audio.state().music.playing).toBe('own')
    expect(audio.state().missing.join()).not.toMatch(/strings/)
  })

  it('that says nothing of its phrases has its layers come and go all the same', async () => {
    const log: string[] = []
    const vague: MakePlayer = async (stage) => ({
      ...(await humming(log)(stage)),
      phraseEnd: () => null,
    })
    const { audio, at, render, events } = await gameOf(
      12,
      {
        dials: { danger: 0 },
        music: { vague: { player: 'vague', layers: { more: { when: { danger: 0.5 } } } } },
      },
      { names: { music: ['vague'] }, players: { vague } },
    )
    audio.music('vague')
    at(1, (game) => game.dial('danger', 1))
    await render()
    expect(log[0]).toBe('vague begins')
    expect(log).toContain('more')
    // Nobody knows where its phrases end, so the layers are asked every eight seconds.
    expect(events.find(({ what }) => what === 'layer in')?.at).toBeCloseTo(8.05, 2)
  })
})

describe('a player that goes by the engine it is given', () => {
  it('has what it lays on its timeline heard at that time, in a rehearsal as well', async () => {
    const onTimeline: MakePlayer = ({ engine, out }) => {
      const source = engine.context.createOscillator()
      source.frequency.value = 660
      source.connect(out)
      engine.scheduler.register({
        lookaheadSec: 0.2,
        clips: () => [{ id: 'hum', startSec: 2 }],
        schedule(_, when) {
          source.start(when)
          return true
        },
        ...{ cancel: () => {}, cancelPending: () => [], cancelAll: () => {} },
      })
      return {
        begin: (at) => engine.transport.start(at),
        ...{ schedule: () => {}, phraseEnd: () => null, end: () => {}, dispose: () => {} },
      }
    }
    const { audio, render } = await gameOf(
      4,
      { music: { own: { player: 'own' } } },
      { names: { music: ['own'] }, players: { own: onTimeline } },
    )
    audio.music('own')
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(2.05, 2)
  })

  it('and breaks at a time of its own does no harm to the rest', async () => {
    const broken: MakePlayer = ({ engine }) => ({
      begin() {
        engine.clock.setIntervalFn(() => {
          throw new Error('it lost count')
        }, 100)
      },
      ...{ schedule: () => {}, phraseEnd: () => null, end: () => {}, dispose: () => {} },
    })
    const { audio, at, render } = await gameOf(
      3,
      {
        music: { own: { player: 'own' } },
        sounds: { more: { files: [fileOf('more.wav', FILES['more.wav'])] } },
      },
      { files: FILES, names: { music: ['own'], sounds: ['more'] }, players: { own: broken } },
    )
    audio.music('own')
    at(1, (game) => game.play('more'))
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(1, 1)
    expect(audio.state().missing.join('\n')).toMatch(/it lost count/)
  })

  it('is told of every stretch once, also while the time stands still', async () => {
    const context = contextOf(3 * RATE)
    const { clock, render } = rehearsal(context)
    const told: number[] = []
    const audio = createGameAudio({
      bank: { format: 1, music: { own: { player: 'own' } } },
      context: () => asAudioContext(context),
      clock: {
        now: clock.now,
        every: (seconds, run) =>
          clock.every(seconds, () => {
            run()
            run()
          }),
      },
      players: {
        own: () => ({
          schedule: (until) => void told.push(until),
          ...{ begin: () => {}, phraseEnd: () => null, end: () => {}, dispose: () => {} },
        }),
      },
    })
    await audio.prepare({ music: ['own'] })
    audio.wake()
    audio.music('own')
    await render()
    expect(told.length).toBeGreaterThan(40)
    expect(told.filter((until, i) => i > 0 && until <= told[i - 1])).toEqual([])
  })
})

describe('two pieces', () => {
  it('are never heard at once: the first has faded before the second comes', async () => {
    const other = tone(700, 3, 0.1)
    const { audio, at, render } = await gameOf(
      9,
      {
        music: {
          calm: BAKED,
          other: {
            phrases: [{ section: 'A', seconds: 3, files: { main: fileOf('o.wav', other) } }],
          },
        },
      },
      { files: { ...FILES, 'o.wav': other }, names: { music: ['calm', 'other'] } },
    )
    audio.music('calm')
    at(2.5, (game) => game.music('other'))
    // The phrase ends at 4.05 and the gap at 5.25.
    at(5, () => expect(audio.state().music).toMatchObject({ playing: null, wished: 'other' }))
    const [heard] = await render()
    expect(toneDb(heard, 330, 5.25, 5.5)).toBeLessThan(-40)
    expect(toneDb(heard, 700, 4.5, 5.2)).toBeLessThan(-60)
    expect(toneDb(heard, 700, 7.5, 8)).toBeCloseTo(-20, 0)
  })
})
