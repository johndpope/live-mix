// A bank heard in a page before anything of it was baked: the page makes each
// sound out of its recipe. This is for whoever is still writing the bank. A game
// that ships has files, which are there sooner and leave the page alone.

import { createGameAudio, type SoundSource } from '@kieranklaassen/live-mix/game'
import { issueLine, readRecipe, renderSound } from '@kieranklaassen/live-mix/headless'

const bank = {
  sounds: {
    step: { sound: 'footstep-gravel', variations: 4, gap: 0.2 },
    knock: { sound: { from: 'door-knock', space: 'stone cellar' } },
  },
  ambience: { night: { beds: { crickets: { sound: 'crickets', level: -12 } } } },
}

const audio = createGameAudio({
  bank,
  async render({ sound }: SoundSource, variation) {
    const { value, issues } = readRecipe(typeof sound === 'string' ? { from: sound } : sound)
    if (!value) throw new Error(issues.map(issueLine).join(', '))
    return renderSound(value, { variation })
  },
})

addEventListener('pointerdown', () => audio.wake())
addEventListener('keydown', ({ key }) => audio.play(key === 'k' ? 'knock' : 'step'))
audio.ambience('night')
await audio.prepare()
