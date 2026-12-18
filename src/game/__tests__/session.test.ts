import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { asAudioContext } from '../../headless/context'
import { contextOf, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createLoader } from '../loader'
import { createLost } from '../lost'
import { createReport } from '../report'
import { createSession } from '../session'
import { type GameBank, type GameClock, type MakePlayer } from '../types'
import { decode, fileOf, rehearsal, shelf, tone, toneDb } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const WORD = tone(1000, 1, 0.3)
const BANK: GameBank = {
  format: 1,
  music: {
    calm: { phrases: [{ section: 'A', seconds: 1, files: { main: fileOf('calm.wav', WORD) } }] },
    own: { player: 'own' },
  },
  ambience: {
    street: {
      beds: { wind: { files: [fileOf('wind.wav', WORD)] } },
      // With every look at it one is due.
      now_and_then: { drip: { every: [0.01, 0.01] } },
    },
  },
  sounds: { drip: { files: [fileOf('drip.wav', WORD)] } },
  lines: { hello: { file: 'word.wav' } },
}

/** A session of two seconds on which one file cannot be touched. */
function sessionOf({ broken = '', player }: { broken?: string; player?: MakePlayer }) {
  const context = contextOf(2 * RATE, { decode })
  const { clock, at, render } = rehearsal(context)
  const asked: number[] = []
  const counted: GameClock = {
    now: clock.now,
    every(seconds, run) {
      asked.push(seconds)
      return clock.every(seconds, run)
    },
  }
  const report = createReport()
  const lost = createLost(clock.now)
  const loader = createLoader({
    ...{ base: '', load: shelf({ 'word.wav': [WORD] }).load, budgetBytes: 2 ** 20 },
    ...{ lost, tell: report.tell },
  })
  const session = createSession({
    ...{ context: asAudioContext(context), bank: BANK, clock: counted, report, seed: 1 },
    wishes: {
      ...{ music: 'calm', ambience: 'street', room: null, dials: {} },
      volumes: { all: 1, music: 1, ambience: 1, effects: 1, voice: 1 },
    },
    loader: {
      ...loader,
      get(wanted) {
        if (wanted.file?.url === broken) throw new Error('it lost its place')
        return loader.get(wanted)
      },
    },
    players: player ? { own: player } : {},
    ...{ lost, describe: () => undefined, isHeard: () => true },
  })
  return { context, session, loader, report, at, render, asked }
}

describe('what sounds on one context', () => {
  it.each(['calm.wav', 'wind.wav', 'drip.wav'])(
    'goes on where one part of it breaks over %s, and that is said',
    async (broken) => {
      const { context, session, loader, report, at, render } = sessionOf({ broken })
      await session.mixer.whole
      await loader.load({ key: 'word.wav', name: 'the line "hello"', file: { url: 'word.wav' } })
      session.begin()
      session.mixer.open(true, 0, 0.01)
      at(0.2, () => session.speech.say('hello', {}, context.currentTime))
      const [heard] = await render()
      expect(toneDb(heard, 1000, 0.5, 1.2)).toBeGreaterThan(-25)
      expect(report.missing.join()).toMatch(/the sound broke.*it lost its place/)
    },
  )

  it('is asked ten times a second, and the engine of a player goes by the same clock', async () => {
    const { session, asked } = sessionOf({
      player: ({ engine }) => {
        engine.clock.setIntervalFn(() => {}, 250)
        return {
          ...{ begin: () => {}, schedule: () => {}, phraseEnd: () => null },
          ...{ end: () => {}, dispose: () => {} },
        }
      },
    })
    session.begin()
    await session.pieces.prepare('own')
    expect(asked).toEqual([0.1, 0.25])
  })
})
