// The devices of the package a recipe can name. They are those that render
// where there is no audio context, and of the instruments those that need no
// sound handed to them before they can play.

import { NODE_DEVICES } from '../../core/devices'
import { type PatchDevice } from '../../core/devices/patch'
import { isWasmDescriptor } from '../../dsp/descriptor'
import { describeStockWasmDevice, SAMPLE_DEVICE_IDS, STOCK_WASM_DEVICES } from '../../dsp/registry'
import { type KnownDevices } from '../devices'
import { sameName } from '../names'
import { type SoundEffectDevice } from './types'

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
    if (id === undefined) return undefined
    const said = `${id} is an effect that a piece can have and a sound effect cannot`
    return { said, near: INSTEAD[id] ?? [] }
  },
}

/** Whether an instrument plays a sound it is given, which a recipe has no way to give it. */
export const needsSound = (id: string): boolean => SAMPLE_DEVICE_IDS.has(id)

/** An effect as a recipe has it: by its name alone where nothing on it is set. */
export function effectOf({
  deviceId: device,
  preset,
  params,
}: PatchDevice): string | SoundEffectDevice {
  if (preset === undefined && params === undefined) return device
  return { device, ...(preset ? { preset } : {}), ...(params ? { params } : {}) }
}
