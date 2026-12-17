// What hears a group of a game while it is rehearsed. It keeps no sound, only
// how strong it was in each tenth of a second, so a long rehearsal takes no
// more memory for it than a short one.

import { describe, expect, it } from 'vitest'

import { Meter } from '../game/meter'
import { loudnessOf } from '../piece/series'
import { contextOf, playing, RATE, rendered } from './context-support'

const SECONDS = 3
/** By the standard a sine at this pitch that is at full scale on both sides is at 0 LUFS. */
const tone = Float32Array.from(
  { length: 2 * RATE },
  (_, i) => 0.1 * Math.sin((2 * Math.PI * 997 * i) / RATE),
)

async function heard(channels: Float32Array[]): Promise<Float32Array> {
  const context = contextOf(SECONDS * RATE)
  const meter = new Meter(context)
  const source = playing(context, channels)
  source.connect(meter)
  source.start()
  await rendered(context)
  return meter.power(SECONDS)
}

describe('a meter', () => {
  it('has how strong a sound was in each tenth of a second, as the ear weighs it', async () => {
    const power = await heard([tone, tone])
    expect(power).toHaveLength(30)
    expect(loudnessOf(power, 0, 20)).toBeCloseTo(-20, 1)
    expect([...power.subarray(21)]).toEqual(Array.from({ length: 9 }, () => 0))
  })

  it('hears one channel on both sides, as it is heard', async () => {
    expect(loudnessOf(await heard([tone]), 0, 20)).toBeCloseTo(-20, 1)
  })

  it('has nothing where nothing was heard', async () => {
    const context = contextOf(RATE)
    const meter = new Meter(context)
    await rendered(context)
    expect([...meter.power(1)]).toEqual(Array.from({ length: 10 }, () => 0))
  })
})
