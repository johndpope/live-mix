// The hum of a room: what a fridge, a lamp or a cable leaves in a recording, at
// the 50 or 60 waves a second of the mains and at their multiples. It lies still
// under all that is played, and far softer. A note is told by its row of partials,
// where a soft one counts nearly as much as a loud one, so a high note with few of
// them was read as the lowest note of the hum. Here the hum is taken out of what is
// measured. What is played stays as it was recorded.

/** The mains, in waves a second, and how far off that they are at most, as a share. */
const MAINS = [50, 60] as const
const OFF = 0.0015
/** So many multiples of it are looked for. The lowest that is there is one of the first of them, and there are two at least. */
const MULTIPLES = 16
const [LOWEST, LEAST] = [4, 2]
/** A recording is looked at in pieces of this length, in seconds, each half a piece after the one before. */
const PIECE_SEC = 0.4
/** The hum is told from so many of the quietest pieces, and there it is still: no louder in one than in another by more than this, as a ratio. */
const QUIET = 5
const STILL = 1.5
/** In those it stands out from what lies so far beside it, in Hz, by so much, as a ratio. */
const [BESIDE_HZ, STANDS_OUT] = [10, 4]
/** How nearly its frequency can be told, in Hz. */
const NEARLY = 0.12
/** All of it is as far under the loudest piece as this, as a power: 12 dB. What is louder is a note that is held. */
const UNDER = 10 ** -1.2
/** Under this there is nothing to hear, as a power. */
const SILENT = 1e-12

/** A tone in a piece: how loud it is and where in its wave, as two amplitudes. */
type Swing = readonly [cos: number, sin: number]

/** A line of the hum, with how loud it is where nothing else sounds. */
interface Line {
  readonly hz: number
  readonly loud: number
}

const loudOf = ([cos, sin]: Swing): number => Math.hypot(cos, sin)

/** A channel without the hum of its room. One that has none is given back as it is. */
export function withoutHum(channel: Float32Array, sampleRate: number): Float32Array {
  const size = 2 * Math.round((PIECE_SEC / 2) * sampleRate)
  const pieces = Math.floor((2 * channel.length) / size) - 1
  if (pieces < QUIET) return channel
  const lines = linesOf(channel, sampleRate, { size, pieces })
  if (lines.length === 0) return channel
  const out = Float64Array.from(channel)
  for (const { hz, loud } of lines) {
    const swings = Array.from({ length: pieces }, (_, i) =>
      swingIn(channel, sampleRate, hz, { from: (i * size) / 2, size }),
    )
    takeOut(out, 2 * Math.PI * (hz / sampleRate), stillOnly(swings, loud), size / 2)
  }
  return Float32Array.from(out)
}

/** The lines of the hum in a channel. None where there is no hum. */
function linesOf(
  channel: Float32Array,
  sampleRate: number,
  { size, pieces }: { readonly size: number; readonly pieces: number },
): readonly Line[] {
  const powers = Array.from({ length: pieces }, (_, i) => {
    const from = (i * size) / 2
    return { from, power: powerOf(channel.subarray(from, from + size)) }
  }).sort((a, b) => a.power - b.power)
  const quiet = powers.slice(0, QUIET)
  // The mains are there all the time. What is silent once has none.
  if (quiet[0].power < SILENT) return []
  for (const mains of MAINS) {
    const found: (Line & { readonly multiple: number })[] = []
    for (let multiple = 1; multiple <= MULTIPLES; multiple += 1) {
      const line = lineAt(channel, sampleRate, multiple * mains, { size, quiet })
      if (line) found.push({ ...line, multiple })
      if (multiple === LOWEST && found.length === 0) break
    }
    const loudest = found.reduce((most, one) => (one.loud > most.loud ? one : most), {
      ...{ hz: mains, loud: 0, multiple: 1 },
    })
    const turns = loudest.hz / loudest.multiple
    const own = found.filter(({ hz, multiple }) => Math.abs(hz - multiple * turns) < 2 * NEARLY)
    const power = own.reduce((sum, { loud }) => sum + (loud * loud) / 2, 0)
    const isHum =
      own.length >= LEAST &&
      own[0].multiple <= LOWEST &&
      Math.abs(turns / mains - 1) < OFF + NEARLY / loudest.hz &&
      power < UNDER * powers[pieces - 1].power
    if (isHum) return own.map(({ multiple, loud }) => ({ hz: multiple * turns, loud }))
  }
  return []
}

/** The line that lies still at a frequency in the quietest pieces of a channel. Undefined where there is none. */
function lineAt(
  channel: Float32Array,
  sampleRate: number,
  hz: number,
  { size, quiet }: { readonly size: number; readonly quiet: readonly { readonly from: number }[] },
): Line | undefined {
  let [least, most, sum, turns] = [Infinity, 0, 0, 0]
  for (const { from } of quiet) {
    const loud = loudOf(swingIn(channel, sampleRate, hz, { from, size }))
    for (const other of [hz - BESIDE_HZ, hz + BESIDE_HZ]) {
      const beside = loudOf(swingIn(channel, sampleRate, other, { from, size }))
      if (loud < STANDS_OUT * beside) return undefined
    }
    least = Math.min(least, loud)
    most = Math.max(most, loud)
    if (most > STILL * least) return undefined
    sum += loud
    // How far it gets ahead of the frequency from the first half of the piece to the second.
    const [a, b] = [from, from + size / 2].map((at) =>
      swingIn(channel, sampleRate, hz, { from: at, size: size / 2 }),
    )
    turns += Math.atan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1])
  }
  const ahead = (turns / QUIET / Math.PI) * (sampleRate / size)
  return { hz: hz + ahead, loud: sum / QUIET }
}

/** How a tone swings in a piece of a channel, counted from the first frame of the channel. */
function swingIn(
  channel: Float32Array,
  sampleRate: number,
  hz: number,
  { from, size }: { readonly from: number; readonly size: number },
): Swing {
  const turn = (2 * Math.PI * hz) / sampleRate
  const [stepCos, stepSin] = [Math.cos(turn), Math.sin(turn)]
  const [fadeCos, fadeSin] = [Math.cos((2 * Math.PI) / size), Math.sin((2 * Math.PI) / size)]
  let [cos, sin] = [Math.cos(turn * from), Math.sin(turn * from)]
  let [fade, other] = [1, 0]
  let [re, im] = [0, 0]
  for (let i = from; i < from + size; i += 1) {
    const value = channel[i] * (1 - fade)
    re += value * cos
    im += value * sin
    ;[cos, sin] = [cos * stepCos - sin * stepSin, sin * stepCos + cos * stepSin]
    ;[fade, other] = [fade * fadeCos - other * fadeSin, other * fadeCos + fade * fadeSin]
  }
  return [(2 * re) / size, (2 * im) / size]
}

/** The swings of a line with those drawn anew in which something else sounds: from the ones before and after that. */
function stillOnly(swings: readonly Swing[], loud: number): readonly Swing[] {
  const isStill = swings.map((swing) => {
    const its = loudOf(swing)
    return its < STILL * loud && its > loud / STILL
  })
  return swings.map((swing, i) => {
    if (isStill[i]) return swing
    const before = isStill.lastIndexOf(true, i)
    const after = isStill.indexOf(true, i)
    if (before < 0 && after < 0) return [0, 0]
    if (before < 0) return swings[after]
    if (after < 0) return swings[before]
    const share = (i - before) / (after - before)
    const [a, b] = [swings[before], swings[after]]
    return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])]
  })
}

/** Takes a line out of some samples. Between the middles of two pieces it goes over from the one to the other. */
function takeOut(out: Float64Array, turn: number, swings: readonly Swing[], hop: number): void {
  const last = swings.length - 1
  for (let i = 0; i <= last + 1; i += 1) {
    const [from, to] = [i * hop, i > last ? out.length : (i + 1) * hop]
    const [a, b] = [swings[Math.max(0, i - 1)], swings[Math.min(last, i)]]
    const [stepCos, stepSin] = [Math.cos(turn), Math.sin(turn)]
    let [cos, sin] = [Math.cos(turn * from), Math.sin(turn * from)]
    for (let n = from; n < to; n += 1) {
      const share = i > last ? 1 : (n - from) / hop
      out[n] -= (a[0] + share * (b[0] - a[0])) * cos + (a[1] + share * (b[1] - a[1])) * sin
      ;[cos, sin] = [cos * stepCos - sin * stepSin, sin * stepCos + cos * stepSin]
    }
  }
}

const powerOf = (samples: Float32Array): number =>
  samples.reduce((sum, value) => sum + value * value, 0) / samples.length
