// The stretch that a held note goes round in. The notes are made by arithmetic,
// so what they do by themselves is known, and what the sampler plays of them
// after their recordings are over is held against that.

import { describe, expect, it, vi } from 'vitest'

import { type Patch } from '../../../core/devices/patch'
import { compileFromDisk } from '../../../dsp/__tests__/render-support'
import { ZONE_SAMPLER_DEVICE } from '../../../dsp/devices/zone-sampler.gen'
import { renderPatch } from '../../../dsp/patch-render'
import { prepareZoneLoad } from '../../../dsp/zones/zone-map'
import { hertz, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { alikeIn } from '../joins'
import { type Loop } from '../own'
import { roundIn } from '../round'
import { type Held, heldNote, SPEAKS_SEC } from './made-held'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const NOTE = 67
const HZ = hertz(NOTE)
const CAPACITY = ZONE_SAMPLER_DEVICE.zones ?? { maxZones: 0, maxSamples: 0, poolFloats: 0 }

const found = (wave: Float32Array, hz: number | undefined = HZ): Loop | undefined =>
  roundIn([wave], RATE, { from: 0, to: wave.length, hz })

/** The same where there has to be one. */
function roundOf(held: Held): Loop & { wave: Float32Array } {
  const wave = heldNote(held)
  const loop = found(wave)
  if (!loop) throw new Error('nothing was found that it goes round in')
  return { ...loop, wave }
}

/** Pipes an octave apart that sound together for 6 s, each so many cents off. Their waves go in and out of step. */
function pipes(key: number, cents: readonly number[]): Float32Array {
  const out = new Float32Array(6 * RATE)
  cents.forEach((off, octave) => {
    const pipe = tone(6, hertz(key + 12 * octave + off / 100), [
      [1, 0.12],
      [2, 0.05],
      [3, 0.03],
    ])
    out.forEach((_, i) => (out[i] += pipe[i]))
  })
  return shaped(out, (sec) => Math.min(1, sec / 0.05, (6 - sec) / 0.05))
}

const PATCH: Patch = {
  ...{ id: 'held', name: 'Held', category: 'keys', description: 'One recording and nothing else.' },
  instrument: {
    deviceId: 'zone-sampler',
    params: { attack: 0.001, release: 0.05, tone: 18_000, velocity: 0, volume: 0 },
  },
  effects: [],
}

/** What the sampler plays of it where its key is held for so many seconds. */
async function played({ wave, ...loop }: Loop & { wave: Float32Array }, seconds: number) {
  const zone = {
    ...{ sample: 'held', rootKey: NOTE },
    loop: { start: loop.start, end: loop.end, crossfadeSec: loop.fadeSec },
  }
  const sounds = { held: { channels: [wave], sampleRate: RATE } }
  const { load } = prepareZoneLoad({ zones: [zone] }, sounds, CAPACITY)
  const { channels } = await renderPatch(PATCH, {
    ...{ durationSec: seconds, sampleRate: RATE, sliceMs: 0, compile: compileFromDisk },
    phrase: { notes: [{ atSec: 0, durSec: seconds, note: NOTE, gain: 1 }] },
    zones: load ?? undefined,
  })
  return channels[0]
}

/** How loud a sound is from second to second, each over a whole number of its vibrato's turns, in dB. */
function levels(wave: Float32Array, from: number, to: number, spanSec: number): number[] {
  const span = Math.round(spanSec * RATE)
  const all: number[] = []
  for (let at = Math.round(from * RATE); at + span <= to * RATE; at += Math.round(span / 4)) {
    let sum = 0
    for (let i = at; i < at + span; i += 1) sum += wave[i] ** 2
    all.push(10 * Math.log10(sum / span))
  }
  return all
}

/** How many times a wave goes up through zero in a second, stretch by stretch: its pitch where its first partial is by far the strongest. */
function pitches(wave: Float32Array, from: number, to: number, spanSec: number): number[] {
  // The first partial alone, by a filter that is laid over the wave twice.
  const width = Math.round(RATE / HZ / 2)
  const once = smooth(smooth(wave, width), width)
  const all: number[] = []
  const ups: number[] = []
  for (let i = Math.round(from * RATE); i < to * RATE; i += 1)
    if (once[i - 1] < 0 && once[i] >= 0) ups.push(i - once[i] / (once[i] - once[i - 1]))
  const count = Math.round(spanSec * HZ)
  for (let i = count; i < ups.length; i += count)
    all.push(1200 * Math.log2((count * RATE) / (ups[i] - ups[i - count]) / HZ))
  return all
}

function smooth(wave: Float32Array, width: number): Float32Array {
  const out = new Float32Array(wave.length)
  let sum = 0
  for (let i = 0; i < wave.length; i += 1) {
    sum += wave[i] - (i >= width ? wave[i - width] : 0)
    out[i] = sum / width
  }
  return out
}

const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)

describe('the stretch that a held note goes round in', () => {
  const violin = roundOf({ seconds: 6 })

  it('lies between where it has spoken and where it is let go, and is a second at least', () => {
    const { start, end, fadeSec } = violin
    expect(start - fadeSec * RATE).toBeGreaterThan(SPEAKS_SEC * RATE)
    expect(end).toBeLessThan((6 + SPEAKS_SEC) * RATE)
    expect(end - start).toBeGreaterThanOrEqual(RATE)
  })

  it('is a long one where the note is held for long, so that it comes round seldom', () => {
    expect((violin.end - violin.start) / RATE).toBeGreaterThan(3)
  })

  it('runs over into its start for no more than half of itself', () => {
    expect(violin.fadeSec).toBeGreaterThan(0.05)
    expect(violin.fadeSec * RATE).toBeLessThanOrEqual((violin.end - violin.start) / 2)
  })

  it('has its ends wave on wave, also where a wave takes longer than a moment', () => {
    const wave = heldNote({ seconds: 6, note: 23, vibrato: [4.8, 14], bass: true })
    const { start = 0, end = 0, fadeSec = 0 } = found(wave, hertz(23)) ?? {}
    expect(end - start).toBeGreaterThanOrEqual(RATE)
    expect(alikeIn(wave, { start, end, fade: Math.round(fadeSec * RATE) })).toBeGreaterThan(0.9)
  })

  it.each([
    ['because a place that is out of step is worth less', 72, 0.85],
    ['because those beside the one that was found are looked at', 79, 0.95],
  ])('has its ends in step where pipes sound a few cents apart, %s', (_, key, least) => {
    const wave = pipes(key, [0, 4, -5])
    const { start = 0, end = 0, fadeSec = 0 } = found(wave, hertz(key)) ?? {}
    expect(end - start).toBeGreaterThanOrEqual(RATE)
    expect(alikeIn(wave, { start, end, fade: Math.round(fadeSec * RATE) })).toBeGreaterThan(least)
  })

  it('holds whole turns of its vibrato', () => {
    const turns = (5.5 * (violin.end - violin.start)) / RATE
    expect(Math.abs(turns - Math.round(turns))).toBeLessThan(0.08)
  })

  it('sounds for as long as its key is held, as loud and as high as it did', async () => {
    const sound = await played(violin, 14)
    const [turn, after] = [1 / 5.5, violin.end / RATE]
    const own = levels(violin.wave, 0.5, 5.8, 2 * turn)
    const goes = levels(sound, 0.5, 13.5, 2 * turn)
    expect(goes.length).toBeGreaterThan(2 * own.length)
    // The sampler turns all of it up or down by the same.
    const by = levels(sound, 0.5, 3, 1)[0] - levels(violin.wave, 0.5, 3, 1)[0]
    expect(Math.max(...goes) - by).toBeLessThan(Math.max(...own) + 0.3)
    expect(Math.min(...goes) - by).toBeGreaterThan(Math.min(...own) - 0.3)
    // Over a turn of the vibrato the pitch is that of the note, at every join as elsewhere.
    expect(spread(pitches(sound, after - 1, 13.5, turn))).toBeLessThan(4)
  })

  it('stays as loud as it was there where a breath runs out', async () => {
    const breath = roundOf({ seconds: 5, louder: -1.3 })
    const sound = await played(breath, 12)
    const goes = levels(sound, breath.start / RATE, 11.5, 2 / 5.5)
    expect(spread(goes)).toBeLessThan(2)
    // What it lost in its recording by then is twice as much.
    expect(spread(levels(breath.wave, 0.5, 5, 2 / 5.5))).toBeGreaterThan(4)
  })

  it('is found in both sides of a recording at once', () => {
    const wave = heldNote({ seconds: 5 })
    const other = heldNote({ seconds: 5, vibrato: [5.5, 10] })
    const loop = roundIn([wave, other], RATE, { from: 0, to: wave.length, hz: HZ })
    const turns = (5.5 * ((loop?.end ?? 0) - (loop?.start ?? 0))) / RATE
    expect(turns).toBeGreaterThan(5)
    expect(Math.abs(turns - Math.round(turns))).toBeLessThan(0.08)
  })
})

describe('a note that goes round nowhere', () => {
  it('is over too soon', () => {
    expect(found(heldNote({ seconds: 1 }))).toBeUndefined()
  })

  it('was struck, and dies away', () => {
    const struck = shaped(
      tone(5, HZ, [
        [1, 0.4],
        [2, 0.2],
        [3, 0.1],
      ]),
      (at) => 10 ** (-at / 2),
    )
    expect(found(struck)).toBeUndefined()
  })

  it('gets louder all the time', () => {
    expect(found(heldNote({ seconds: 4, louder: 5 }))).toBeUndefined()
  })
})
