// Music that a game plays from notes while it runs, and not from files, so that
// a dial can turn a control of an instrument in the middle of a phrase.

import { NODE_DEVICES } from '@kieranklaassen/live-mix'
import { describeStockWasmDevice } from '@kieranklaassen/live-mix/dsp'
import { createGameAudio } from '@kieranklaassen/live-mix/game'

/** The notes of a phrase of four seconds: a low A twice a second, and three keys over it. */
const notes = {
  pulse: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((at) => {
    return { at, seconds: 0.4, note: 33, velocity: at % 1 === 0 ? 0.9 : 0.6 }
  }),
  keys: [
    { at: 0, seconds: 1.8, note: 60, velocity: 0.5 },
    { at: 1, seconds: 1.8, note: 64, velocity: 0.4 },
    { at: 2, seconds: 1.9, note: 67, velocity: 0.5 },
  ],
}

const bank = {
  dials: { danger: 0 },
  rooms: { cave: { space: 'cave' } },
  music: {
    watch: {
      live: true,
      layers: { calm: { parts: ['keys'], when: { danger: [0, 0.5] } } },
      parts: {
        pulse: {
          patch: { instrument: { deviceId: 'ladder-bass' }, effects: [{ deviceId: 'tape' }] },
          level: -6,
          turns: [{ dial: 'danger', param: 'cutoff', from: 200, to: 3000 }],
        },
        keys: { patch: { instrument: { deviceId: 'felt-piano' } }, pan: 0.2, room: -6 },
      },
      phrases: [{ section: 'A', seconds: 4, notes }],
    },
  },
}

const audio = createGameAudio({
  bank,
  device: (id) => describeStockWasmDevice(id) ?? NODE_DEVICES.find((each) => each.id === id),
})
audio.room('cave')
audio.music('watch')

addEventListener('pointerdown', () => audio.wake())
addEventListener('pointermove', ({ clientX }) => audio.dial('danger', clientX / innerWidth))
await audio.prepare()
