// The display of Spread (`cpp/devices/spread/spread.h`): width by frequency.
// Frequency runs across and width upward. The line is the gain the device
// gives the sides at each frequency, worked out from the same three region
// split the sound goes through (two stages, each a split whose parts are in
// phase, so the gain is a plain number); the bars behind it are how wide the sound
// coming out is in each band, the sides against the middle, taken from the
// two sides the plate hears. Three points set the regions' widths and two set
// the splits.

import { Fft } from '../../../core/devices/native/cleanup/fft'
import {
  INK,
  clamp,
  clipped,
  fillBetween,
  fillRect,
  follow,
  freqGrid,
  ground,
  handle,
  hzOfX,
  hzText,
  label,
  rule,
  trace,
  xOfHz,
  type Box,
  type Point,
} from '../display-kit'
import {
  plateDisplay,
  type DisplayFrame,
  type DisplayHandle,
  type DisplayView,
  type PlateFace,
} from '../plate-display'

// --- The curve, as `spread.h` makes it ----------------------------------------

/** `kTopOfRange`: no stage is tuned above this share of the sample rate. */
export const SPREAD_TOP_OF_RANGE = 0.45

/** The six settings the curve is made from, in the parameters' own units. */
export interface SpreadCurve {
  low: number
  mid: number
  high: number
  lowHz: number
  highHz: number
  slope: number
}

/**
 * The share of the sound a split at `corner` gives the part below it, heard at
 * `hz`: 1 / (1 + w²), with w the frequency over the corner through the tangent
 * (the filters are bilinear). The part above gets the rest, and the two are in
 * phase, so a share is a plain number.
 */
function below(hz: number, corner: number, sampleRate: number): number {
  const tuned = Math.min(corner, SPREAD_TOP_OF_RANGE * sampleRate)
  const w =
    Math.tan((Math.PI * Math.min(hz, 0.499 * sampleRate)) / sampleRate) /
    Math.tan((Math.PI * tuned) / sampleRate)
  return 1 / (1 + w * w)
}

/** One stage of the curve: `Stage::process`, with l, m and h this stage's share of the widths. */
function stage(
  hz: number,
  lowHz: number,
  highHz: number,
  l: number,
  m: number,
  h: number,
  sampleRate: number,
): number {
  const a = below(hz, lowHz, sampleRate)
  const b = below(hz, highHz, sampleRate)
  return l * a + (1 - a) * (m * b + h * (1 - b))
}

/**
 * A region's width shared between the two stages, as `share` in `spread.h`:
 * stage two gives 1 + slope·(√width - 1) and stage one what is left of the width.
 */
function shared(width: number, slope: number): [number, number] {
  const second = 1 + slope * (Math.sqrt(Math.max(0, width)) - 1)
  return [second > 0 ? Math.max(0, width) / second : 0, second]
}

/** The gain the device gives the sides at `hz`: 0 is mono there, 1 as it came, 2 twice as wide. */
export function spreadGain(hz: number, set: SpreadCurve, sampleRate: number): number {
  const l = shared(set.low, set.slope)
  const m = shared(set.mid, set.slope)
  const h = shared(set.high, set.slope)
  return (
    stage(hz, set.lowHz, set.highHz, l[0], m[0], h[0], sampleRate) *
    stage(hz, set.lowHz, set.highHz, l[1], m[1], h[1], sampleRate)
  )
}

/**
 * What Make at 1 puts beside a mono sound at `hz`, its sides against its
 * middle: the same curve for what each width has over 1 (`aim` in `spread.h`).
 */
export function spreadMade(hz: number, set: SpreadCurve, sampleRate: number): number {
  return spreadGain(
    hz,
    {
      ...set,
      low: Math.max(0, set.low - 1),
      mid: Math.max(0, set.mid - 1),
      high: Math.max(0, set.high - 1),
    },
    sampleRate,
  )
}

/** The curve's settings as a view has them. */
export function spreadCurveOf(view: Pick<DisplayView, 'value'>): SpreadCurve {
  return {
    low: view.value('low'),
    mid: view.value('mid'),
    high: view.value('high'),
    lowHz: view.value('lowHz'),
    highHz: view.value('highHz'),
    slope: view.value('slope'),
  }
}

// --- How wide the sound is, band by band -----------------------------------------

/** Bands a third of an octave wide, the first centred on 40 Hz and the last on 12.7 kHz. */
export const SPREAD_BANDS = 26
const BAND_FIRST_HZ = 40
/** Under this power (a tone of -70 dBFS) a band holds nothing to measure. */
const BAND_FLOOR = 1e-7
/** A band this far under the loudest one, in dB, is drawn at its faintest. */
export const SPREAD_FAINT_DB = 40
/** How strongly the faintest band that sounds is drawn, against 1 for the loudest. */
export const SPREAD_FAINTEST = 0.25

/** How strongly a band is drawn: 1 for the loudest band, falling by the dB to `SPREAD_FAINTEST`. */
export function spreadStrength(power: number, loudest: number): number {
  if (!(power > 0) || !(loudest > 0)) return 0
  const under = -10 * Math.log10(Math.min(1, power / loudest))
  return Math.max(SPREAD_FAINTEST, 1 - (1 - SPREAD_FAINTEST) * (under / SPREAD_FAINT_DB))
}

/** The edges of band `n`, in Hz. */
export function spreadBand(n: number): [number, number] {
  const centre = BAND_FIRST_HZ * Math.pow(2, n / 3)
  return [centre / Math.pow(2, 1 / 6), centre * Math.pow(2, 1 / 6)]
}

/** What the display keeps between frames. */
interface SpreadState {
  /** Work space for the transform: the middle in the real part, the sides in the imaginary. */
  re: Float64Array
  im: Float64Array
  /** Each band's width as drawn, and how strongly: its level against the loudest band (0 to 1). */
  width: Float32Array
  lit: Float32Array
  /** The power of each band's middle and of its sides as the bars hold them: up at once, down slowly. */
  middle: Float32Array
  sides: Float32Array
  /** What was measured on the last frame, before it is smoothed. */
  measured: Float32Array
  power: Float32Array
}

/** The samples of one window of sound, and the transform that takes it apart. */
const SPREAD_POINTS = 2048
const spreadTransform = new Fft(SPREAD_POINTS)

/**
 * The sides against the middle in each band of one window of sound: `width[n]`
 * is their ratio as levels (0 for a mono sound, 1 where the sides are as loud
 * as the middle) and `power[n]` the band's power, middle and sides together
 * (1 for a full-scale tone). One transform does both: the middle is its real
 * part and the sides its imaginary part, and the two spectra are told apart by
 * the bins that mirror each other.
 */
export function spreadWidths(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  state: Pick<SpreadState, 're' | 'im' | 'measured' | 'power'>,
): void {
  const { re, im, measured, power } = state
  const size = SPREAD_POINTS
  // The newest `size` samples; a shorter window is followed by silence.
  const have = Math.min(left.length, right.length)
  const from = Math.max(0, have - size)
  for (let i = 0; i < size; i++) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
    const l = from + i < have ? left[from + i] : 0
    const r = from + i < have ? right[from + i] : 0
    re[i] = hann * 0.5 * (l + r)
    im[i] = hann * 0.5 * (l - r)
  }
  spreadTransform.forward(re, im)
  // A full-scale tone on a bin reads size/4 there and half that beside it: 1 as a power.
  const scale = 16 / (1.5 * size * size)
  const binHz = sampleRate / size
  for (let n = 0; n < SPREAD_BANDS; n++) {
    const [lowHz, highHz] = spreadBand(n)
    let first = Math.ceil(lowHz / binHz)
    let last = Math.ceil(highHz / binHz) - 1
    // A band narrower than a bin takes the bin nearest its centre.
    if (last < first) first = last = Math.round(Math.sqrt(lowHz * highHz) / binHz)
    first = Math.max(1, first)
    last = Math.min(size / 2 - 1, Math.max(first, last))
    let middle = 0
    let sides = 0
    for (let k = first; k <= last; k++) {
      const aRe = re[k]
      const aIm = im[k]
      const bRe = re[size - k]
      const bIm = im[size - k]
      // M[k] = (Z[k] + conj Z[-k]) / 2 and S[k] = (Z[k] - conj Z[-k]) / 2i.
      middle += 0.25 * ((aRe + bRe) * (aRe + bRe) + (aIm - bIm) * (aIm - bIm))
      sides += 0.25 * ((aRe - bRe) * (aRe - bRe) + (aIm + bIm) * (aIm + bIm))
    }
    power[n] = (middle + sides) * scale
    measured[n] = middle > 0 ? Math.sqrt(sides / middle) : sides > 0 ? Infinity : 0
  }
}

// --- The picture -----------------------------------------------------------------

/** The width scale runs a little past 0 and 2, so a point at the end of its travel is whole. */
export const SPREAD_TOP_WIDTH = 2.2
export const SPREAD_FOOT_WIDTH = -0.2
/**
 * The bars hold the middle and the sides of each band as two meters do, up at
 * once and down slowly, and stand at the one against the other. So a loud note
 * in the middle brings a bar down at once, however wide the hiss it stood on.
 */
const BAR_RISE_SEC = 0.06
const BAR_FALL_SEC = 0.5
/** Under this held power a band's bar stays where it stood. */
const HELD_FLOOR = 1e-12
/** The accent of the loudest band's bar; a quieter band's is this times its strength. */
export const SPREAD_BAR_ALPHA = 0.7
const BAR_ALPHA = SPREAD_BAR_ALPHA
/** Safe holding by less than this is not drawn. */
const HELD_LEAST_DB = -0.1

export const spreadBox = (view: Pick<DisplayView, 'width' | 'height'>): Box => ({
  x: 4,
  y: 4,
  w: view.width - 8,
  h: view.height - 8,
})

/** Where a width stands in the box: 2 near the top, 0 near the foot. */
export function spreadY(width: number, box: Box): number {
  return box.y + ((SPREAD_TOP_WIDTH - width) / (SPREAD_TOP_WIDTH - SPREAD_FOOT_WIDTH)) * box.h
}

export function spreadWidthOfY(y: number, box: Box): number {
  return SPREAD_TOP_WIDTH - ((y - box.y) / box.h) * (SPREAD_TOP_WIDTH - SPREAD_FOOT_WIDTH)
}

/** A curve across the box as points, one every second pixel and one on each split. */
function curvePoints(
  box: Box,
  set: SpreadCurve,
  sampleRate: number,
  scale = 1,
  gain: typeof spreadGain = spreadGain,
): Point[] {
  const points: Point[] = []
  const at = (x: number): Point => [x, spreadY(scale * gain(hzOfX(x, box), set, sampleRate), box)]
  for (let x = 0; x <= box.w; x += 2) points.push(at(box.x + x))
  for (const hz of [set.lowHz, set.highHz]) {
    const x = xOfHz(hz, box)
    const after = points.findIndex((point) => point[0] > x)
    points.splice(after === -1 ? points.length : after, 0, at(x))
  }
  return points
}

type Region = 'low' | 'mid' | 'high'
const REGION_NAMES: Readonly<Record<Region, string>> = { low: 'Low', mid: 'Mid', high: 'High' }

/** Where a parameter starts, or `fallback` for a name the device lacks. */
const startOf = (view: DisplayView, param: string, fallback: number): number =>
  view.spec(param)?.default ?? fallback

function rangeOf(view: DisplayView, param: string, fallback: [number, number]): [number, number] {
  const spec = view.spec(param)
  return spec ? [spec.min, spec.max] : fallback
}

/**
 * The handles are asked for without the frame, so without the sample rate: a
 * split's point is then placed by the curve at 48 kHz. Drawn, it stands on the
 * curve of the rate the device runs at, which lies within a pixel of it.
 */
const SPLIT_RATE = 48000

function spreadHandles(view: DisplayView, sampleRate = SPLIT_RATE): DisplayHandle[] {
  const box = spreadBox(view)
  const set = spreadCurveOf(view)
  // A region's point stands in the middle of its region, at the width it is set to.
  const middles: Readonly<Record<Region, number>> = {
    low: Math.sqrt(20 * set.lowHz),
    mid: Math.sqrt(set.lowHz * set.highHz),
    high: Math.sqrt(set.highHz * 20000),
  }
  const region = (key: Region): DisplayHandle => {
    const [min, max] = rangeOf(view, key, [0, 2])
    return {
      key,
      name: REGION_NAMES[key],
      x: xOfHz(middles[key], box),
      y: spreadY(set[key], box),
      drag: (_x, y) => ({ [key]: clamp(spreadWidthOfY(y, box), min, max) }),
      reset: () => ({ [key]: startOf(view, key, 1) }),
    }
  }
  // A split's point stands on the curve at the split and moves across; the wheel sets the slope.
  const splitPoint = (key: 'lowHz' | 'highHz', name: string): DisplayHandle => {
    const [min, max] = rangeOf(view, key, key === 'lowHz' ? [40, 800] : [1000, 12000])
    const [slopeMin, slopeMax] = rangeOf(view, 'slope', [0, 1])
    return {
      key,
      name,
      x: xOfHz(set[key], box),
      y: spreadY(clamp(spreadGain(set[key], set, sampleRate), 0, 2), box),
      drag: (x) => ({ [key]: clamp(hzOfX(x, box), min, max) }),
      wheel: (steps) => ({ slope: clamp(set.slope + 0.1 * steps, slopeMin, slopeMax) }),
      reset: () => ({ [key]: startOf(view, key, set[key]) }),
    }
  }
  return [
    region('low'),
    splitPoint('lowHz', 'Low split'),
    region('mid'),
    splitPoint('highHz', 'High split'),
    region('high'),
  ]
}

/** Hear the two sides and move each band's bar towards what was measured. False when there is nothing to hear. */
function listen(frame: DisplayFrame<SpreadState>): boolean {
  const { state, dt } = frame
  const left = frame.signal?.left
  const right = frame.signal?.right
  if (!frame.powered || !left || !right) {
    state.lit.fill(0)
    return false
  }
  spreadWidths(left.wave, right.wave, frame.sampleRate, state)
  let loudest = 0
  for (let n = 0; n < SPREAD_BANDS; n++) loudest = Math.max(loudest, state.power[n])
  for (let n = 0; n < SPREAD_BANDS; n++) {
    const sounding = state.power[n] > BAND_FLOOR
    // A quiet band is drawn faintly, so a little hiss far out does not pass for a wide sound.
    const strength = sounding ? spreadStrength(state.power[n], loudest) : 0
    if (sounding) {
      // The band's power in its two parts, from their ratio and their sum.
      const ratio = state.measured[n]
      const middle = Number.isFinite(ratio) ? state.power[n] / (1 + ratio * ratio) : 0
      const sides = state.power[n] - middle
      // A still draw, the first frame and a band that was dark start at what is measured.
      const fresh = dt <= 0 || !(state.lit[n] > 0)
      state.middle[n] = fresh
        ? middle
        : follow(state.middle[n], middle, dt, BAR_RISE_SEC, BAR_FALL_SEC)
      state.sides[n] = fresh ? sides : follow(state.sides[n], sides, dt, BAR_RISE_SEC, BAR_FALL_SEC)
      if (state.middle[n] + state.sides[n] > HELD_FLOOR)
        state.width[n] = clamp(
          Math.sqrt(state.sides[n] / Math.max(state.middle[n], 1e-30)),
          0,
          SPREAD_TOP_WIDTH,
        )
    }
    state.lit[n] =
      dt <= 0 ? strength : follow(state.lit[n], strength, dt, BAR_RISE_SEC, BAR_FALL_SEC)
  }
  return true
}

/** The corners words can stand in. */
type Corner = 'head left' | 'head right' | 'foot left' | 'foot right'

/** Put words in the first of `corners` that has no point under it and is not `taken`; says which it took. */
function wordsAt(
  frame: DisplayFrame<SpreadState>,
  box: Box,
  points: readonly { x: number; y: number }[],
  words: string,
  corners: readonly Corner[],
  taken: readonly Corner[] = [],
): Corner | null {
  frame.ctx.font = `8px ${frame.fontFamily}`
  const wide = frame.ctx.measureText(words).width
  for (const corner of corners) {
    if (taken.includes(corner)) continue
    const left = corner.endsWith('left')
    const head = corner.startsWith('head')
    const from = left ? box.x + 2 : box.x + box.w - 2 - wide
    const free = points.every(
      (point) =>
        point.x < from - 6 ||
        point.x > from + wide + 6 ||
        (head ? point.y > box.y + 17 : point.y < box.y + box.h - 17),
    )
    if (!free) continue
    label(
      frame,
      words,
      left ? box.x + 2 : box.x + box.w - 2,
      head ? box.y + 8 : box.y + box.h - 3,
      left ? 'left' : 'right',
    )
    return corner
  }
  return null
}

/** A width as it is said: "mono" at nothing, else the gain on the sides. */
const widthText = (width: number): string => (width < 0.005 ? 'mono' : `×${width.toFixed(2)}`)

const spread = plateDisplay<SpreadState>({
  place: 'window',
  columns: 1,
  params: ['low', 'mid', 'high', 'lowHz', 'highHz', 'slope', 'make'],
  live: { meters: true, stereo: true },
  info: 'Frequency runs across, width up. The line is the width each part of the sound is given; bars are how wide what comes out is, sides against middle, fainter where quiet. Drag a point up or down for a region, across for a split; the wheel there sets Slope. Dashed: what Make adds. Thin: Safe holding.',
  init: () => ({
    re: new Float64Array(SPREAD_POINTS),
    im: new Float64Array(SPREAD_POINTS),
    width: new Float32Array(SPREAD_BANDS),
    lit: new Float32Array(SPREAD_BANDS),
    middle: new Float32Array(SPREAD_BANDS),
    sides: new Float32Array(SPREAD_BANDS),
    measured: new Float32Array(SPREAD_BANDS),
    power: new Float32Array(SPREAD_BANDS),
  }),
  draw(frame) {
    const { ctx, colours, state } = frame
    ground(frame)
    const box = spreadBox(frame)
    const set = spreadCurveOf(frame)
    const right = box.x + box.w
    const zero = spreadY(0, box)
    const one = spreadY(1, box)
    freqGrid(frame, box)
    // Mono at the foot, twice as wide at the top, and as it came between them.
    rule(ctx, box.x, zero, right, zero, { colour: colours.ink, alpha: INK.grid })
    rule(ctx, box.x, spreadY(2, box), right, spreadY(2, box), {
      colour: colours.ink,
      alpha: INK.grid,
    })
    rule(ctx, box.x, one, right, one, { colour: colours.ink, alpha: INK.rule })
    const running = listen(frame)
    const held = running && frame.hasMeter('held') ? Math.min(0, frame.meter('held')) : 0
    clipped(ctx, box, () => {
      // The sound, in the accent: what is happening. A lit band with no sides is a line on the foot.
      if (running)
        for (let n = 0; n < SPREAD_BANDS; n++) {
          if (state.lit[n] < 0.02) continue
          const [lowHz, highHz] = spreadBand(n)
          const x = xOfHz(lowHz, box)
          const y = Math.min(spreadY(state.width[n], box), zero - 1.5)
          fillRect(
            ctx,
            { x: x + 0.5, y, w: xOfHz(highHz, box) - x - 1, h: zero - y },
            colours.accent,
            BAR_ALPHA * state.lit[n],
          )
        }
      // The curve, in the ink: what is set. Filled to the line where nothing is changed.
      const points = curvePoints(box, set, frame.sampleRate)
      fillBetween(
        ctx,
        points,
        [
          [box.x, one],
          [right, one],
        ],
        colours.ink,
        INK.fill,
      )
      // What Make puts beside a mono sound, its sides against its middle: only where a region is over 1.
      const make = frame.value('make')
      if (make > 0 && Math.max(set.low, set.mid, set.high) > 1)
        trace(ctx, curvePoints(box, set, frame.sampleRate, make, spreadMade), {
          colour: colours.ink,
          width: 1,
          alpha: INK.back,
          dash: [2, 2],
        })
      trace(ctx, points, { colour: colours.ink })
      // Safe at work: the curve as the sides get it now, held down by what the device reports.
      if (held < HELD_LEAST_DB)
        trace(ctx, curvePoints(box, set, frame.sampleRate, Math.pow(10, held / 20)), {
          colour: colours.accent,
          width: 1,
        })
    })
    const handles = spreadHandles(frame, frame.sampleRate)
    // The point in hand, in words, on the side away from it; then the scale in two words, where there is room.
    const taken: Corner[] = []
    const hot = handles.find((point) => point.key === frame.hot)
    if (hot) {
      const words =
        hot.key === 'lowHz' || hot.key === 'highHz'
          ? `${hot.name}  ${hzText(set[hot.key])}`
          : `${hot.name}  ${widthText(set[hot.key as Region])}`
      const away: readonly Corner[] =
        hot.x > box.x + box.w / 2
          ? ['head left', 'foot left', 'head right', 'foot right']
          : ['head right', 'foot right', 'head left', 'foot left']
      const took = wordsAt(frame, box, handles, words, away)
      if (took) taken.push(took)
    }
    for (const [words, corner] of [
      ['wide', 'head right'],
      ['mono', 'foot right'],
    ] as const)
      wordsAt(frame, box, handles, words, [corner], taken)
    for (const point of handles) handle(frame, point.x, point.y, { hot: frame.hot === point.key })
  },
  handles: (view) => spreadHandles(view),
})

export const SPREAD_FACES: Readonly<Record<string, PlateFace>> = {
  spread: {
    display: spread,
    face: ['high', 'make'],
    // "High split" is wider than a knob's column and broke over two lines.
    labels: { lowHz: 'Lo split', highHz: 'Hi split' },
  },
}
