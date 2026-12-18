// The devices of the package a recipe can name. They are those that render
// where there is no audio context, and of the instruments those that need no
// sound handed to them before they can play.

import { NODE_DEVICES } from '../../core/devices'
import { isWasmDescriptor } from '../../dsp/descriptor'
import { describeStockWasmDevice, SAMPLE_DEVICE_IDS, STOCK_WASM_DEVICES } from '../../dsp/registry'
import { type KnownDevices } from '../devices'
import { listed, sameName } from '../names'
import { chainNamed } from '../piece/effects'
import { quoted } from '../say'

/** The effects that only a piece can have, since they do not render without an audio context. */
const OF_A_PIECE = [...STOCK_WASM_DEVICES, ...NODE_DEVICES]
  .filter((device) => device.category !== 'instrument' && !isWasmDescriptor(device))
  .map(({ id }) => id)

const CUTS = '"lowCut" and "highCut" of a layer'

/** What a recipe has that comes nearest to some of these. */
const INSTEAD: Readonly<Record<string, readonly string[]>> = {
  compressor: ['ambient-comp', 'fet-limiter'],
  'convolver-reverb': ['hall-reverb', 'plate-reverb'],
  delay: ['analog-delay', 'tape-echo'],
  eq3: ['ambient-eq', CUTS],
  filter: ['auto-filter', CUTS],
  'parametric-eq': ['ambient-eq', CUTS],
  utility: ['"level" and "pan" of a layer'],
}

export const RENDERED_DEVICES: KnownDevices = {
  describe: (id) => {
    const device = describeStockWasmDevice(id)
    return device && isWasmDescriptor(device) ? device : undefined
  },
  ids: STOCK_WASM_DEVICES.filter(isWasmDescriptor)
    .map(({ id }) => id)
    .filter((id) => !SAMPLE_DEVICE_IDS.has(id)),
  otherEffect: (asked) => {
    const id = sameName(asked, OF_A_PIECE)
    if (id !== undefined) {
      const said = `${id} is an effect that a piece can have and a sound effect cannot`
      return { said, near: INSTEAD[id] ?? [] }
    }
    const devices = chainNamed(asked)?.map(({ deviceId }) => deviceId)
    if (!devices) return undefined
    const said = `${quoted(asked)} is a chain of effects, which a sound effect names one by one: ${listed(devices)}`
    return { said, near: [] }
  },
}

/** Whether an instrument plays a sound it is given, which a recipe has no way to give it. */
export const needsSound = (id: string): boolean => SAMPLE_DEVICE_IDS.has(id)
