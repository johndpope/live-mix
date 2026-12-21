// Parameter table for the StereoWidener device (cpp/devices/stereo-widener):
// kkfonie's widener, its source copied from Felt/Bloom/Sympathetic/Thesis. Ids
// must match StereoWidenerParam in stereo_widener_device.h.
//
// Width law (bass below 200 Hz is kept narrower throughout):
//   0.00-0.50  mono -> normal stereo (side gain 0 -> 1)
//   0.50-0.75  M/S side boost (side gain 1 -> 1.75)
//   0.75-1.00  side gain -> 2.5, allpass decorrelation blends in from 0.75,
//              a 0.8 ms Haas delay on the right channel from 0.85
// The device ramps width changes over 5 ms.

import { type ParamSpec } from '../../core/params'
import { defineWasmDevice, WasmDevice, type WasmDeviceOptions } from '../WasmDevice'

export const STEREO_WIDENER_PARAMS = {
  width: {
    id: 0,
    name: 'Width',
    min: 0,
    max: 1,
    default: 0.5,
    taper: 'linear',
    unit: '',
    description:
      'How wide the stereo image is above the bass. Low folds it to mono, the middle leaves it alone, high pushes the sides out. The bass narrows as it rises.',
  },
} as const satisfies Record<string, ParamSpec>

export type StereoWidenerParamName = keyof typeof STEREO_WIDENER_PARAMS

export const STEREO_WIDENER_DEVICE = defineWasmDevice({
  id: 'stereo-widener',
  // Static literal so Vite can rewrite it to a hashed asset URL at build time.
  wasm: () => new URL('../wasm/stereo-widener.wasm', import.meta.url),
  params: STEREO_WIDENER_PARAMS,
})

export type StereoWidener = WasmDevice<typeof STEREO_WIDENER_PARAMS>

/**
 * kkfonie's stereo widener as a stereo insert. `width` 0 is mono,
 * 0.5 is the untouched stereo image, 1 is the full M/S boost plus allpass
 * decorrelation and micro-Haas; bass below 200 Hz stays narrow throughout.
 */
export function createStereoWidener(
  context: BaseAudioContext,
  options: WasmDeviceOptions<typeof STEREO_WIDENER_PARAMS> = {},
): Promise<StereoWidener> {
  return WasmDevice.create(context, STEREO_WIDENER_DEVICE, options)
}
