// Run by check-pack.mjs in an empty folder where the packed library is all
// that is installed: the version it says it is, a patch on a thread and a score
// around it, in plain Node.

import {
  LIVE_MIX_VERSION,
  createScore,
  defaultStrip,
  masterDestination,
} from '@kieranklaassen/live-mix'
import { bounceScore } from '@kieranklaassen/live-mix/headless'
import { Pool } from '@kieranklaassen/live-mix/node'
import released from '@kieranklaassen/live-mix/package.json' with { type: 'json' }

if (LIVE_MIX_VERSION !== released.version) {
  throw new Error(`version ${released.version} says that it is ${LIVE_MIX_VERSION}`)
}

const piano = await new Pool().run('patch', {
  patch: {
    id: 'piano',
    name: 'Piano',
    category: 'keys',
    description: '',
    instrument: { deviceId: 'felt-piano' },
    effects: [{ deviceId: 'plate-reverb' }],
  },
  durationSec: 1,
  phrase: { notes: [{ atSec: 0, durSec: 0.5, note: 60 }] },
})
heard('a patch', piano)

const score = createScore({ id: 'try', name: 'Try' })
score.sources = [{ id: 'piano', durationSec: 1 }]
score.tracks = [
  {
    kind: 'audio',
    id: 'keys',
    name: 'Keys',
    destination: masterDestination(),
    strip: defaultStrip(),
    clips: [
      {
        id: 'once',
        sourceId: 'piano',
        startSec: 0,
        offsetSec: 0,
        durationSec: 1,
        fadeInSec: 0,
        fadeOutSec: 0.1,
        fadeCurve: 'linear',
        gainDb: 0,
      },
    ],
  },
]
score.master.inserts = [{ id: 'hall', deviceId: 'hall-reverb', params: {}, bypass: false }]
heard('a score', await bounceScore(score, { durationSec: 1.5, sources: () => piano }))

function heard(what, { channels }) {
  if (!channels[0].some((x) => Math.abs(x) > 0.01)) {
    throw new Error(`${what} is silent`)
  }
}
