// The devices of the package a recipe can name. They are those that render
// where there is no audio context, and of the instruments those that need no
// sound handed to them before they can play.

import { isWasmDescriptor } from '../../dsp/descriptor'
import { describeStockWasmDevice, SAMPLE_DEVICE_IDS, STOCK_WASM_DEVICES } from '../../dsp/registry'
import { type KnownDevices } from '../devices'

export const RENDERED_DEVICES: KnownDevices = {
  describe: (id) => {
    const device = describeStockWasmDevice(id)
    return device && isWasmDescriptor(device) ? device : undefined
  },
  ids: STOCK_WASM_DEVICES.filter(isWasmDescriptor)
    .map(({ id }) => id)
    .filter((id) => !SAMPLE_DEVICE_IDS.has(id)),
}

/** Whether an instrument plays a sound it is given, which a recipe has no way to give it. */
export const needsSound = (id: string): boolean => SAMPLE_DEVICE_IDS.has(id)
