import { describe, expect, it } from 'vitest'

import { type DeviceDescriptor } from '../../core/devices/registry'
import { controlNamed, type KnownDevices, namedDevice, readControls, readEffect } from '../devices'
import { FieldReader } from '../fields'

const create = (): never => {
  throw new Error('reading a document makes no device')
}

const ECHO: DeviceDescriptor = {
  id: 'tape-echo',
  name: 'Tape Echo',
  kind: 'wasm',
  category: 'delay',
  version: 1,
  params: {
    time: {
      id: 0,
      name: 'Time',
      min: 20,
      max: 2000,
      default: 400,
      taper: 'log',
      unit: 'ms',
    },
    feedback: {
      id: 1,
      name: 'Repeats',
      min: 0,
      max: 1,
      default: 0.4,
      taper: 'linear',
      unit: '',
    },
    heads: {
      id: 2,
      name: 'Heads',
      min: 0,
      max: 2,
      default: 0,
      taper: 'linear',
      unit: '',
      choices: ['One', 'Two apart', 'All'],
    },
  },
  presets: { 'Worn Out': { feedback: 0.7 }, Slap: { time: 90 } },
  create,
}
const PIANO: DeviceDescriptor = {
  id: 'felt-piano',
  name: 'Felt Piano',
  kind: 'wasm',
  category: 'instrument',
  version: 1,
  params: {},
  create,
}

const KNOWN: KnownDevices = {
  ids: [ECHO.id, PIANO.id],
  describe: (id) => [ECHO, PIANO].find((device) => device.id === id),
}

function effect(value: unknown) {
  const reader = new FieldReader()
  return { effect: readEffect(value, 'effects[0]', KNOWN, reader), issues: reader.issues }
}

describe('a device in a document', () => {
  it('is named alone, or with a preset and controls', () => {
    expect(effect('tape-echo')).toEqual({ effect: { deviceId: 'tape-echo' }, issues: [] })
    expect(effect({ device: 'tape-echo', preset: 'Slap', params: { feedback: 0.2 } })).toEqual({
      effect: { deviceId: 'tape-echo', preset: 'Slap', params: { feedback: 0.2 } },
      issues: [],
    })
  })

  it('is found however its name, its preset and its controls are spelled', () => {
    expect(effect({ device: 'Tape Echo', preset: 'worn out', params: { Repeats: 0.2 } })).toEqual({
      effect: { deviceId: 'tape-echo', preset: 'Worn Out', params: { feedback: 0.2 } },
      issues: [],
    })
  })

  it('tells all that is wrong with it at once, each with what is nearest', () => {
    const { issues } = effect({ device: 'tape-echo', preset: 'Slop', params: { tim: 4 }, mix: 1 })
    expect(issues).toEqual([
      {
        kind: 'wrong',
        path: 'effects[0].mix',
        message: 'there is no "mix" here, where device, preset and params can stand',
      },
      {
        kind: 'wrong',
        path: 'effects[0].preset',
        message: 'tape-echo has no preset "Slop"',
        near: ['Slap'],
      },
      {
        kind: 'wrong',
        path: 'effects[0].params.tim',
        message: 'tape-echo has no control "tim"',
        near: ['time'],
      },
    ])
  })

  it('is refused when it is an instrument where an effect is meant, and the other way round', () => {
    expect(effect('felt-piano').issues[0].message).toBe('felt-piano is an instrument and no effect')

    const reader = new FieldReader()
    expect(namedDevice('tape-echo', 'sound', 'instrument', KNOWN, reader)).toBeUndefined()
    expect(reader.issues[0].message).toBe('tape-echo is an effect and no instrument')
  })

  it('says the nearest of its own sort for one there is not', () => {
    expect(effect('tape-ecko').issues).toEqual([
      {
        kind: 'wrong',
        path: 'effects[0].device',
        message: 'there is no effect "tape-ecko"',
        near: ['tape-echo'],
      },
    ])
    expect(effect({ preset: 'Slap' }).issues[0].message).toContain('names no device')
  })
})

describe('the controls of a device in a document', () => {
  function controls(value: unknown) {
    const reader = new FieldReader()
    return { values: readControls(ECHO, value, 'params', reader), issues: reader.issues }
  }

  it('takes the name of a setting for its number', () => {
    expect(controls({ heads: 'two apart' })).toEqual({ values: { heads: 1 }, issues: [] })
    expect(controls({ heads: 2 })).toEqual({ values: { heads: 2 }, issues: [] })
    expect(controls({ heads: 'three' }).issues[0].message).toBe(
      '"three" is not a setting of Heads, which is one of One, Two apart or All',
    )
  })

  it('brings a value into the range of its control, and says so', () => {
    expect(controls({ time: 5000 })).toEqual({
      values: { time: 2000 },
      issues: [
        {
          kind: 'mended',
          path: 'params.time',
          message: 'Time in ms goes from 20 to 2000: 5000 was brought to 2000',
        },
      ],
    })
  })

  it('reads a share over 1 as percent, and says so', () => {
    const { values, issues } = controls({ feedback: 40 })
    expect(values).toEqual({ feedback: 0.4 })
    expect(issues).toEqual([
      {
        kind: 'mended',
        path: 'params.feedback',
        message: 'Repeats goes from 0 to 1: 40 was read as 40 percent',
      },
    ])
  })

  it('brings a share a little over 1 to 1, since nobody writes that little in percent', () => {
    for (const [asked, percent] of [
      [1.2, 0.012],
      [1.27, 0.0127],
      [2, 0.02],
    ]) {
      expect(controls({ feedback: asked })).toEqual({
        values: { feedback: 1 },
        issues: [
          {
            kind: 'mended',
            path: 'params.feedback',
            message: `Repeats goes from 0 to 1: ${asked} was brought to 1, and ${asked} percent is written ${percent}`,
          },
        ],
      })
    }
    // Over 2 it can only be percent, and over 100 it is too much of either.
    expect(controls({ feedback: 2.5 }).values).toEqual({ feedback: 0.025 })
    expect(controls({ feedback: 140 }).issues[0].message).toBe(
      'Repeats goes from 0 to 1: 140 was brought to 1',
    )
  })

  it('leaves out a control it cannot read and keeps the rest', () => {
    const { values, issues } = controls({ time: 'slow', feedback: 0.5, constructor: 1 })
    expect(values).toEqual({ feedback: 0.5 })
    expect(issues.map(({ path }) => path)).toEqual(['params.time', 'params.constructor'])
  })

  it('knows a control by its key or by the name a panel prints', () => {
    expect(controlNamed(ECHO, 'feedback')).toBe('feedback')
    expect(controlNamed(ECHO, 'repeats')).toBe('feedback')
    expect(controlNamed(ECHO, 'toString')).toBeUndefined()
    // A key comes before the name of another that is spelled like it.
    const { time, feedback } = ECHO.params
    const params = { tone: { ...time, name: 'Colour' }, colour: { ...feedback, name: 'Tone' } }
    const crossed = { ...ECHO, params }
    expect(controlNamed(crossed, 'Tone')).toBe('tone')
    expect(controlNamed(crossed, 'Colour')).toBe('colour')
  })
})
