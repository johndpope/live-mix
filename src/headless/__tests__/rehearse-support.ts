// What the tests of a rehearsal share: a bank and a script go in, and what a
// game made of them comes out. Each thing in the banks is a tone of its own, so
// that it can be told from all others in what is heard.

import { expect } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { tone } from '../../game/__tests__/support'
import { readBank } from '../../game/bank'
import { type Rehearsal, rehearse } from '../game/rehearse'
import { readScript } from '../game/script'
import { readStretch } from '../game/stretch'
import { GAME_RATE } from '../game/thing'
import { thingsOf } from '../game/things'
import { issueLine, stops } from '../issues'
import { canSay, type GameReport } from '../report'
import { type ToolHost } from '../tools/host'
import { withFiles } from './game-support'
import { hostOf } from './tools-support'

/** A file that holds a tone. */
export const pure = (hz: number, seconds: number, gain: number): PlanarAudio => ({
  channels: [tone(hz, seconds, gain)],
  sampleRate: GAME_RATE,
})

/** A recipe of a tone that is over after a tenth of a second, or that goes round. */
export const toned = (pitch: number, more: JsonObject = {}): JsonObject => ({
  ...{ title: 'Tone', seconds: 0.1, layers: { tone: { kind: 'tone', pitch } } },
  ...more,
})

/** What each thing sounds at, in Hz. */
export const [LOW, HIGH, CHASE, STEP, VOICE, WIND] = [300, 700, 220, 1500, 1000, 5200]

/** The recordings that a bank can name. */
export const FILES = withFiles({
  // Each fills its bar, which is a second.
  ...{ './low.wav': pure(LOW, 1, 0.3), './high.wav': pure(HIGH, 1, 0.3) },
  './chase.wav': pure(CHASE, 1, 0.3),
  './welcome.wav': pure(VOICE, 2, 0.2),
})

/** What a game does, and for how long. */
export interface Cues {
  readonly script: readonly JsonObject[]
  readonly seconds: number
  /** Which of its seconds are heard, where not all of them are. */
  readonly stretch?: readonly number[]
}

/** What came of it, and which things of the bank were made for that, by their places in it. */
export type Rehearsed = Rehearsal & { readonly game: GameReport; readonly made: readonly string[] }

/** Rehearses a bank that has nothing wrong in it. */
export async function rehearsed(
  bank: JsonObject,
  cues: Cues,
  over: Partial<ToolHost> = {},
): Promise<Rehearsed> {
  const host = hostOf(over)
  const { value, issues } = readBank({ title: 'Harbour', ...bank })
  if (!value) throw new Error(issues.map(issueLine).join('\n'))
  const found = await thingsOf(value, host)
  const read = readScript(cues, value)
  const { value: stretch, issues: ofIt } = readStretch(cues.stretch, cues.seconds)
  const all = [...found.issues, ...read.issues, ...ofIt]
  if (stops(all) || !read.value) throw new Error(all.map(issueLine).join('\n'))
  const made: string[] = []
  const things = found.things.map((thing) => ({
    ...thing,
    make(...run: Parameters<typeof thing.make>) {
      made.push(thing.path)
      return thing.make(...run)
    },
  }))
  const order = { bank: value, ...found, things, script: read.value, stretch }
  const its = await rehearse(order, host)
  const { game, problems, remarks } = its.report
  if (!game) throw new Error('the report has nothing of the game')
  // Whoever spoke of a rehearsal is told what a report on one can say, and that is by these codes.
  for (const { code } of [...problems, ...remarks]) expect(canSay('game', code), code).toBe(true)
  return { ...its, game, made: made.sort() }
}
