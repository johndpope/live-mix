// What a game plays and what it drops, asked with no page, as a test asks it.
// Nothing sounds: the context is a stand-in, and the time is moved by hand.

import { createGameAudio } from '@kieranklaassen/live-mix/game'
import { asAudioContext, createMockOfflineContext } from '@kieranklaassen/live-mix/testing'

const bank = { sounds: { step: { sound: 'footstep-snow', gap: 0.2 } } }
const context = asAudioContext(createMockOfflineContext({ sampleRate: 48_000, length: 480_000 }))
const second = { channels: [new Float32Array(48_000)], sampleRate: 48_000 }

let now = 0
const turns = new Set<() => void>()

const audio = createGameAudio({
  bank,
  context: () => context,
  render: () => Promise.resolve(second),
  clock: {
    now: () => now,
    every(_, turn) {
      turns.add(turn)
      return () => turns.delete(turn)
    },
  },
})
await audio.prepare()
audio.wake()

for (const at of [0, 0.1, 0.2]) {
  now = at
  for (const turn of turns) turn()
  audio.play('step')
}
// A name that the bank does not have.
audio.play('stpe')

const { played, dropped, missing } = audio.state()
console.log({ played, dropped, missing })
