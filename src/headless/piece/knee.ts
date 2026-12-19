// A compressor whose knee nobody wrote has one of 30 dB: it comes in so slowly
// over its threshold that at a gentle ratio it takes next to nothing off
// anything. Whoever wrote a threshold and a ratio wanted something taken, so
// that is told, with how much a narrow knee would take.

import { COMPRESSOR_PARAMS, compressorNodeCurve } from '../../core/devices/native/Compressor'
import { dbToGain, gainToDb } from '../../core/devices/native/units'
import { type PatchDevice } from '../../core/devices/patch'
import { type FieldReader, inside } from '../fields'
import { amount } from '../say'

/** How loud a peak is that is looked at, in dB: few of a part or of a group go higher. */
const PEAK = -6
/** A narrow knee, which is the one to write. */
const NARROW = 6
/** Next to nothing is less than the first of these, and something is the other one at least, in dB. */
const TAKES = { nothing: 1, something: 2 } as const

/** Says of an effect that it is a compressor which takes next to nothing for want of a knee. */
export function tellWideKnee(
  { deviceId, preset, params = {} }: PatchDevice,
  path: string,
  reader: FieldReader,
): void {
  if (deviceId !== 'compressor' || preset !== undefined || params.knee !== undefined) return
  const { threshold, ratio, knee } = COMPRESSOR_PARAMS
  const takes = (wide: number): number => {
    const curve = compressorNodeCurve(
      params.threshold ?? threshold.default,
      wide,
      params.ratio ?? ratio.default,
    )
    return PEAK - gainToDb(curve(dbToGain(PEAK)))
  }
  const [now, then] = [takes(knee.default), takes(NARROW)]
  if (now >= TAKES.nothing || then < TAKES.something) return
  const said = (db: number): string => amount(Number(db.toFixed(1)))
  reader.mended(
    inside(path, 'params'),
    `takes ${said(now)} dB off a peak at ${PEAK} dB: where no "knee" is written it is ${knee.default} dB, ` +
      `and the compressor comes in that slowly. With "knee": ${NARROW} it takes ${said(then)} dB there`,
  )
}
