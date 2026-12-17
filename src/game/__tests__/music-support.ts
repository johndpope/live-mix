// Music for the tests of a game's sound: an instrument that gives a pure tone,
// parts that are played on it, and a player as a game may bring one.

import { type PatchDevice } from '../../core/devices/patch'
import { FM_BASS_DESCRIPTOR } from '../../dsp/devices/fm-bass.gen'
import { type BankPart, type MakePlayer } from '../types'

/** A pure sine for as long as its key is down. */
export const SINE: PatchDevice = {
  deviceId: 'fm-bass',
  params: {
    ...{ depth: 0, body: 0, sub: 0, feedback: 0, bite: 0.01 },
    ...{ decay: 20, release: 0.05, glide: 0, volume: -12 },
  },
}

/** A part that is played on `instrument`. */
export function partOf(
  more: Partial<BankPart> = {},
  instrument = SINE,
): Required<Pick<BankPart, 'patch'>> & BankPart {
  const patch = { id: 'sine', name: 'Sine', category: 'test', description: '' }
  return { patch: { ...patch, instrument, effects: [] }, ...more }
}

/** Finds the one instrument there is. */
export const device = (id: string) => (id === 'fm-bass' ? FM_BASS_DESCRIPTOR : undefined)

/** A player that hums for as long as it plays, in phrases of three seconds, and writes down what it is told. */
export function humming(log: string[] = []): MakePlayer {
  return ({ engine, out, name }) => {
    const source = engine.context.createOscillator()
    source.frequency.value = 660
    source.connect(out)
    let from = 0
    return {
      begin(at) {
        from = at
        source.start(at)
        log.push(`${name} begins`)
      },
      schedule: (_, { layers }) => void log.push([...layers].join(' ')),
      phraseEnd: (time) => (time < from ? null : from + (Math.floor((time - from) / 3) + 1) * 3),
      end(at) {
        source.stop(at + 0.2)
        log.push(`${name} ends`)
      },
      dispose: () => source.disconnect(),
    }
  }
}
