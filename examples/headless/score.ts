// A score rendered with no page: the document an app would play, with a sound
// for its clips made on the spot, written as a WAV file.

import { writeFile } from 'node:fs/promises'

import {
  createScore,
  defaultStrip,
  encodeWav,
  masterDestination,
  type PlanarAudio,
} from '@kieranklaassen/live-mix'
import { bounceScore } from '@kieranklaassen/live-mix/headless'
import '@kieranklaassen/live-mix/node'

const RATE = 48_000

/** Two seconds of a tone that dies away. */
function tone(hz: number): PlanarAudio {
  const wave = Float32Array.from({ length: 2 * RATE }, (_, i) => {
    return 0.4 * Math.exp(-i / (0.4 * RATE)) * Math.sin((2 * Math.PI * hz * i) / RATE)
  })
  return { channels: [wave], sampleRate: RATE }
}
const sounds: Record<string, PlanarAudio> = { low: tone(220), high: tone(330) }

const score = createScore({ id: 'two-tones', name: 'Two tones' })
score.sources = Object.keys(sounds).map((id) => ({ id }))
score.returns = [
  {
    id: 'hall',
    name: 'Hall',
    destination: masterDestination(),
    strip: defaultStrip(),
    device: { id: 'hall-1', deviceId: 'hall-reverb', params: {}, bypass: false },
  },
]
score.tracks = [
  {
    kind: 'audio',
    id: 'tones',
    name: 'Tones',
    destination: masterDestination(),
    strip: defaultStrip({ sends: [{ target: 'hall', level: 0.4 }] }),
    clips: ['low', 'high', 'low'].map((sourceId, index) => ({
      id: `clip-${index}`,
      sourceId,
      startSec: index * 1.5,
      offsetSec: 0,
      durationSec: 2,
      fadeInSec: 0,
      fadeOutSec: 0.1,
      fadeCurve: 'linear',
      gainDb: 0,
    })),
  },
]

const audio = await bounceScore(score, { durationSec: 7, sources: ({ id }) => sounds[id] })
await writeFile('two-tones.wav', new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
