// The jobs a thread can be given. What each of them makes is held by the tests
// of what it calls. Here it is what gets lost on the way to a thread: a sound
// is made from plain data, with the recordings in it handed over beside it.

import { describe, expect, it } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { inline, type SoundJob } from '../jobs'
import { readRecipe, renderSound, type SoundRecipe } from '../sound'

const recipeOf = (layers: object): SoundRecipe => {
  const { value, issues } = readRecipe({ title: 'A test', seconds: 0.2, layers })
  if (!value) throw new Error(JSON.stringify(issues))
  return value
}
const make = (job: SoundJob): Promise<PlanarAudio> => inline.run('sound', structuredClone(job))

describe('the job that makes a sound from its recipe', () => {
  const knock = recipeOf({ body: { kind: 'struck', material: 'wood' } })

  it('makes the variation that is asked for, at the rate that is', async () => {
    const asked = { variation: 2, sampleRate: 32_000 }
    const made = await make({ recipe: knock, ...asked })
    expect(made).toEqual(await renderSound(knock, asked))
    expect(made.sampleRate).toBe(32_000)
    expect(made).not.toEqual(await make({ recipe: knock, sampleRate: 32_000 }))
  })

  it('plays the recordings that it is handed, and misses any other', async () => {
    const ramp = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 9))
    const recipe = recipeOf({ tape: { kind: 'recorded', sound: 'my tape' } })
    const recorded = { 'my tape': { channels: [ramp], sampleRate: 48_000 } }
    expect(await make({ recipe, recorded })).toEqual(
      await renderSound(recipe, { sounds: () => recorded['my tape'] }),
    )
    const named = recipeOf({ tape: { kind: 'recorded', sound: 'constructor' } })
    for (const job of [{ recipe }, { recipe: named, recorded }]) {
      await expect(make(job)).rejects.toThrow('it is not here')
    }
  })

  it('ends when it is told to', async () => {
    const signal = AbortSignal.abort(new Error('enough'))
    await expect(inline.run('sound', { recipe: knock }, { signal })).rejects.toThrow('enough')
  })
})
