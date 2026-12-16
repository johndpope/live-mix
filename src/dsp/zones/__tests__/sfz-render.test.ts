// An SFZ file with several ways of playing on one key, rendered through the
// device that plays zone maps: one recording is to be measured, and not a heap
// of them. Each recording carries a partial of its own, so it can be told from
// the others in what comes out.

import { describe, expect, it } from 'vitest'

import { type Patch } from '../../../core/devices/patch'
import { compileFromDisk } from '../../__tests__/render-support'
import { ZONE_SAMPLER_DEVICE } from '../../devices/zone-sampler.gen'
import { noteFrequency, renderPatch } from '../../patch-render'
import { parseSfz } from '../sfz'
import { prepareZoneLoad, type ZoneMap, type ZoneSample } from '../zone-map'

const RATE = 48_000
const KEY = 60
const HZ = noteFrequency(KEY)
const CAPACITY = ZONE_SAMPLER_DEVICE.zones ?? { maxZones: 0, maxSamples: 0, poolFloats: 0 }

/** Middle C with a partial `marker` times above it. */
function marked(marker: number): ZoneSample {
  const channel = new Float32Array(RATE)
  for (let i = 0; i < channel.length; i += 1) {
    const phase = (2 * Math.PI * HZ * i) / RATE
    channel[i] = 0.2 * (Math.sin(phase) + Math.sin(marker * phase) / 2)
  }
  return { channels: [channel], sampleRate: RATE }
}

const MARKERS: Readonly<Record<string, number>> = { one: 3, two: 5, three: 7, four: 9 }
const SOUNDS = Object.fromEntries(
  Object.entries(MARKERS).map(([name, marker]) => [`Takes/${name}.wav`, marked(marker)]),
)

const PATCH: Patch = {
  id: 'marked-takes',
  name: 'Marked takes',
  category: 'keys',
  description: 'Four marked tones on one key, with no envelope to speak of.',
  instrument: {
    deviceId: 'zone-sampler',
    params: { attack: 0.001, release: 0.01, tone: 18_000, velocity: 0, volume: 0 },
  },
  effects: [],
}

/** Middle C struck twice, half a second apart. */
async function twice(map: ZoneMap): Promise<Float32Array> {
  const { plan, load } = prepareZoneLoad(map, SOUNDS, CAPACITY)
  expect(plan.ok).toBe(true)
  const { channels } = await renderPatch(PATCH, {
    durationSec: 1,
    sampleRate: RATE,
    phrase: {
      notes: [0, 0.5].map((atSec) => ({ atSec, durSec: 0.4, note: KEY, gain: 0.8 })),
    },
    zones: load ?? undefined,
    compile: compileFromDisk,
    sliceMs: 0,
  })
  return channels[0]
}

/** How loud `hz` is in the third of a second after `sec`, in dB of full scale. */
function level(audio: Float32Array, sec: number, hz: number): number {
  const from = Math.round((sec + 0.05) * RATE)
  const n = Math.round(0.3 * RATE)
  let re = 0
  let im = 0
  let sum = 0
  for (let i = 0; i < n; i += 1) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
    const phase = (2 * Math.PI * hz * i) / RATE
    re += window * audio[from + i] * Math.cos(phase)
    im -= window * audio[from + i] * Math.sin(phase)
    sum += window
  }
  return 20 * Math.log10((2 * Math.hypot(re, im)) / sum + 1e-12)
}

/** The recordings that are heard after `sec`: those whose own partial is within 40 dB of the note. */
const heard = (audio: Float32Array, sec: number): string[] =>
  Object.keys(MARKERS).filter(
    (name) => level(audio, sec, HZ * MARKERS[name]) > level(audio, sec, HZ) - 40,
  )

describe('an instrument file with four recordings on one key, rendered', () => {
  const alone = twice({ zones: [{ sample: 'Takes/one.wav', rootKey: KEY }] })

  it('sounds one articulation, as loud as that recording is by itself', async () => {
    const { map } = parseSfz(
      [
        '<control> default_path=Takes/',
        '<global> sw_lokey=c0 sw_hikey=d#0 sw_default=c0 lokey=c3 hikey=c5 pitch_keycenter=c4',
        ...Object.keys(MARKERS).flatMap((name, i) => [
          `<group> sw_last=${12 + i} sw_label=${name}`,
          `<region> sample=${name}.wav`,
        ]),
      ].join('\n'),
    )
    const audio = await twice(map)
    for (const sec of [0, 0.5]) {
      expect(heard(audio, sec)).toEqual(['one'])
      expect(level(audio, sec, HZ)).toBeCloseTo(level(await alone, sec, HZ), 2)
    }
  })

  it('sounds one random take at a time, and the next one at the next note', async () => {
    const { map } = parseSfz(
      [
        '<control> default_path=Takes/',
        '<global> lokey=c3 hikey=c5 pitch_keycenter=c4',
        ...Object.keys(MARKERS).map(
          (name, i) => `<region> sample=${name}.wav lorand=${i / 4} hirand=${(i + 1) / 4}`,
        ),
      ].join('\n'),
    )
    const audio = await twice(map)
    expect([heard(audio, 0), heard(audio, 0.5)]).toEqual([['one'], ['two']])
    for (const sec of [0, 0.5]) {
      expect(level(audio, sec, HZ)).toBeCloseTo(level(await alone, sec, HZ), 2)
    }
  })
})
