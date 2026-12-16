// The least a page needs to play a sound by its name: a file, a bank that names
// it, and a press, before which a browser lets nothing sound.

import { createGameAudio } from '@kieranklaassen/live-mix/game'

const door = { url: 'door-creaks/door-creaks@1.wav', start: 0, frames: 480_000, sampleRate: 48_000 }
const bank = { sounds: { door: { files: [door] } } }
const audio = createGameAudio({ bank, base: '/' })

addEventListener('pointerdown', () => audio.wake())
document.querySelector('button')?.addEventListener('click', () => audio.play('door'))
await audio.prepare()
