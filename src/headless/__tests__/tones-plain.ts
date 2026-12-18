// The loops of the search for tones, each written as plainly as what it does
// can be said. What the search runs is faster and has to come to the same, to
// the last bit: `report-tones-plain.test.ts` holds the two against each other,
// and `report-tones-course.test.ts`.

import { seededRandom } from '../../core/clips/chance'
import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Partials } from '../report/tones-course'
import { dbOf, hzOf, maxOf, noteAt, PARTIAL, powerOf, toEven } from '../report/tones-figures'
import { type Line } from '../report/tones-lines'
import {
  BINS,
  earAt,
  earNear,
  framesOf,
  HIGHEST_HZ,
  HOP,
  PAD,
  SIZE,
  TONES_RATE,
  type Tops,
} from '../report/tones-looks'

/** Numbers by chance for the two to reckon with, which are the same ones each time. */
export function byChance(name: string) {
  const random = seededRandom(1, name)
  return {
    random,
    /** A whole number from 0 on, and lower than `count`. */
    oneOf: (count: number): number => Math.floor(count * random()),
    /** Noise that is no louder than `gain`. */
    noise: (length: number, gain = 1): Float32Array =>
      Float32Array.from({ length }, () => gain * (2 * random() - 1)),
  }
}

/** Every `by`th sample of a side, with what lies over the new rate taken out first. */
export function thinnedPlainly(samples: Float32Array, by: number): Float32Array {
  const half = 10 * by
  const taps = Array.from({ length: half + 1 }, (_, i) => {
    const x = (Math.PI * 0.9 * i) / by
    return (i === 0 ? 1 : Math.sin(x) / x) * (0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)))
  })
  const all = taps.reduce((sum, tap, i) => sum + (i === 0 ? tap : 2 * tap), 0)
  const at = (n: number): number => samples[n] ?? 0
  return Float32Array.from({ length: Math.ceil(samples.length / by) }, (_, n) =>
    taps
      .map((tap) => tap / all)
      .reduce(
        (sum, tap, i) =>
          i === 0 ? tap * at(n * by) : sum + tap * (at(n * by - i) + at(n * by + i)),
        0,
      ),
  )
}

/** The power of every look at a part, one after the other. */
export function looksPlainly(
  sides: readonly Float32Array[],
  { size = SIZE, pad = PAD, bins = BINS, gain = 1 } = {},
): Float64Array[] {
  const hann = Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (size + 1)),
  )
  const sum = hann.reduce((all, each) => all + each, 0)
  const window = hann.map((each) => each * ((2 * gain) / sum))
  const fft = new Fft(pad)
  return Array.from({ length: framesOf(sides) }, (_, frame) => {
    const from = frame * HOP - size / 2
    const seen = sides.map((side) => side.subarray(Math.max(0, from), Math.max(0, from + size)))
    // A look that begins before the part does is taken, however soft it is.
    if (from >= 0 && seen.every((side) => side.every((x) => Math.abs(x) < 1e-5 / gain))) {
      return new Float64Array(bins)
    }
    const [re, im] = [0, 1].map((side) =>
      Float64Array.from({ length: pad }, (_, i) =>
        i < size ? (sides.at(side)?.[from + i] ?? 0) * window[i] : 0,
      ),
    )
    fft.forward(re, im)
    return Float64Array.from({ length: bins }, (_, k) => {
      const o = k === 0 ? 0 : pad - k
      const both = re[k] * re[k] + im[k] * im[k]
      const power = k === 0 ? both : (both + re[o] * re[o] + im[o] * im[o]) / 2
      return sides.length < 2 ? power : power / 2
    })
  })
}

/** Which of some looks are silent, or noise and nothing else for more than 20 in a row. */
function withNoLine(looks: readonly Float64Array[]): boolean[] {
  const mean = new Float64Array(BINS)
  const ears = Float64Array.from(mean, (_, k) => earAt((k * TONES_RATE) / PAD))
  let lasts = 0
  return looks.map((power) => {
    const heard = power.map((each, k) => each * ears[k])
    mean.forEach((was, k) => (mean[k] = 0.9 * was + (1 - 0.9) * power[k]))
    const most = maxOf(heard)
    let holds = false
    for (let from = Math.trunc((28 * PAD) / TONES_RATE); from < BINS; from += 24) {
      const part = mean.subarray(from, from + 24)
      const k = from + part.indexOf(maxOf(part))
      const beside = [
        middlePlainly(mean.subarray(Math.max(0, k - 14), k - 5)),
        middlePlainly(mean.subarray(k + 6, k + 15)),
      ]
      if (mean[k] > 10 * Math.max(...beside)) holds = true
    }
    const isBroad = heard.reduce((sum, each) => sum + each, 0) > ((1.5 * PAD) / SIZE) * 4 * most
    lasts = isBroad && !holds ? lasts + 1 : 0
    return most === 0 || lasts > 20
  })
}

/** The tops of every look at a part. */
export function topsPlainly(sides: readonly Float32Array[], gain = 1): Tops {
  const looks = looksPlainly(sides, { gain })
  const isEmpty = withNoLine(looks)
  const start = [0]
  const [hz, level]: number[][] = [[], []]
  const bin = TONES_RATE / PAD
  const [first, last] = [28, HIGHEST_HZ].map((edge) => Math.trunc(edge / bin))
  looks.forEach((power, frame) => {
    const least = Math.max(1e-9, maxOf(power, first, last + 1) * 1e-6)
    for (let k = first; k <= last && !isEmpty[frame]; k += 1) {
      if (!(power[k] > least && power[k] > power[k - 1] && power[k] >= power[k + 1])) continue
      const [low, high] = [Math.log(power[k - 1] + 1e-30), Math.log(power[k + 1] + 1e-30)]
      const mid = Math.log(power[k])
      const bend = Math.min(low - 2 * mid + high, -1e-9)
      const beside = Math.max(-0.5, Math.min(0.5, (0.5 * (low - high)) / bend))
      hz.push((k + beside) * bin)
      level.push(Math.exp(mid - 0.25 * (low - high) * beside))
    }
    start.push(hz.length)
  })
  return {
    ...{ frames: looks.length, start: Uint32Array.from(start) },
    ...{ hz: Float64Array.from(hz), power: Float64Array.from(level) },
  }
}

/** The tops followed from look to look: of all pairs of a line and a top that are near enough the best are joined, one after the other. */
export function followedPlainly({ frames, start, hz, power }: Tops): Line[] {
  interface Top {
    readonly frame: number
    readonly hz: number
    readonly note: number
    readonly level: number
  }
  const heard = power.map((each, i) => each * earNear(hz[i]))
  const least = Math.max(maxOf(heard) * 10 ** (-48 / 10), 10 ** (-82 / 10))
  let open: Top[][] = []
  const over: Top[][] = []
  for (let frame = 0; frame < frames; frame += 1) {
    const [from, to] = [start[frame], start[frame + 1]]
    const bar = Math.max(least, maxOf(heard, from, to) * 10 ** (-42 / 10))
    const tops: Top[] = []
    for (let i = from; i < to; i += 1) {
      if (!(heard[i] > bar)) continue
      tops.push({ frame, hz: hz[i], note: noteAt(hz[i]), level: dbOf(heard[i]) })
    }
    const pairs = open.flatMap((line, at) =>
      tops.flatMap((top, t) => {
        const last = line[line.length - 1]
        const reach = 0.45 + 12 * Math.log2(1 + 1.3 / Math.max(top.hz, 20))
        const far = Math.abs(last.note - top.note)
        if (far > reach) return []
        return [{ line, at, top, t, cost: far / reach + Math.abs(last.level - top.level) / 30 }]
      }),
    )
    pairs.sort((a, b) => a.cost - b.cost || a.at - b.at || a.t - b.t)
    const taken = new Set<Top>()
    for (const { line, top } of pairs) {
      if (line[line.length - 1].frame === frame || taken.has(top)) continue
      taken.add(top)
      line.push(top)
    }
    const isOver = (line: Top[]): boolean => frame - line[line.length - 1].frame > 2
    over.push(...open.filter(isOver))
    open = [
      ...open.filter((line) => !isOver(line)),
      ...tops.filter((top) => !taken.has(top)).map((top) => [top]),
    ]
  }
  return [...over, ...open]
    .filter((line) => line.length >= 3)
    .map((line) => {
      const from = line[0].frame
      const [note, level]: number[][] = [[], []]
      line.forEach((top, i) => {
        const before = i === 0 ? top : line[i - 1]
        const long = top.frame - before.frame
        for (let x = 1; x < long; x += 1) {
          note.push(before.note + (x / long) * (top.note - before.note))
          level.push(before.level + (x / long) * (top.level - before.level))
        }
        note.push(top.note)
        level.push(top.level)
      })
      return { from, note: Float32Array.from(note), level: Float32Array.from(level) }
    })
}

/** Lines cut where they leave their pitch, to one side and for three frames. */
export function partedPlainly(lines: readonly Line[]): Line[] {
  return lines.flatMap(({ from, note, level }) => {
    const cuts = [0]
    for (let i = 1; i + 3 <= note.length; i += 1) {
      let [sum, all] = [0, 0]
      for (let x = Math.max(cuts[cuts.length - 1], i - 8); x < i; x += 1) {
        sum += 10 ** (level[x] / 20) * note[x]
        all += 10 ** (level[x] / 20)
      }
      const next = [0, 1, 2].map((x) => note[i + x])
      const isOver = next.every((each) => each - sum / all > 0.7)
      if (isOver || next.every((each) => sum / all - each > 0.7)) cuts.push(i)
    }
    return cuts.flatMap((begins, i) => {
      const ends = cuts.at(i + 1) ?? note.length
      const piece = { note: note.slice(begins, ends), level: level.slice(begins, ends) }
      return ends - begins < 3 ? [] : [{ from: from + begins, ...piece }]
    })
  })
}

/** One place of a frame in which lines are laid out: a tenth of a half step, with the loudest that lies in it. */
export interface Place {
  readonly cell: number
  readonly note: number
  readonly level: number
}

/** The lines laid out: the places of each frame, from the lowest to the highest. */
export function laidPlainly(lines: readonly Line[], frames: number): Place[][] {
  return Array.from({ length: frames + 1 }, (_, frame) => {
    const places = new Map<number, Place>()
    for (const { from, note, level } of lines) {
      if (frame < from || frame >= from + note.length) continue
      const its = { note: note[frame - from], level: level[frame - from] }
      const cell = Math.max(0, Math.min(1079, Math.trunc((its.note - 20) * 10)))
      const known = places.get(cell)
      if (!known || its.level >= known.level) places.set(cell, { cell, ...its })
    }
    return [...places.values()].sort((a, b) => a.cell - b.cell)
  })
}

/** How far from its key a note sounds in some frames of laid out lines, about where it is expected. */
export function besideKeyPlainly(
  laid: readonly (readonly Place[])[],
  { from, to, note }: { readonly from: number; readonly to: number; readonly note: number },
  about: number,
  { reach, known }: { readonly reach: number; readonly known: boolean },
): number {
  const near: { beside: number; weight: number }[] = []
  for (let h = 0; h < 8; h += 1) {
    const place = note + about + PARTIAL[h]
    const lines = laid.slice(from, to).flatMap((places) => {
      const its = places.filter((each) => Math.abs(each.note - place) <= reach + 0.05)
      const [loudest] = its.sort((a, b) => b.level - a.level)
      return its.length === 0 ? [] : [loudest]
    })
    if (lines.length < 2) continue
    for (const line of lines) {
      const weight = 10 ** (line.level / 40) / Math.sqrt(h + 1)
      near.push({ beside: line.note - PARTIAL[h] - note, weight })
    }
  }
  if (near.length === 0) return NaN
  const best = { sum: -1, at: NaN }
  const home = { sum: -1, at: NaN }
  const side = Math.trunc(reach * 100)
  for (let hundredth = -side; hundredth <= side; hundredth += 2) {
    const at = about + hundredth / 100
    let sum = 0
    for (const { beside, weight } of near) {
      const off = (beside - at) / 0.05
      if (Math.abs(off) < 7) sum += Math.exp(-0.5 * off * off) * weight
    }
    sum *= 1 - (0.6 * Math.abs(at - about)) / reach
    if (sum > best.sum) Object.assign(best, { sum, at })
    if (Math.abs(at - about) < 0.07 && sum > home.sum) Object.assign(home, { sum, at })
  }
  return !known || best.sum > 1.3 * home.sum ? best.at : home.at
}

/** The lines within `reach` half steps of a note in one frame. */
function nearPlainly(places: readonly Place[], note: number, reach: number): Place[] {
  const at = toEven((note - 20) * 10)
  return places.filter(({ cell }) => Math.abs(cell - at) <= Math.ceil(reach * 10))
}

const powerIn = (places: readonly Place[]): number =>
  places.reduce((sum, { level }) => sum + powerOf(level), 0)

/** The power of all lines beside the partials of a note in one frame. */
export function powerPlainly(places: readonly Place[], note: number): number {
  let sum = 1e-15
  for (let h = 0; h < 8; h += 1) sum += powerIn(nearPlainly(places, note + PARTIAL[h], 0.35))
  return sum
}

/** How far a note swings in some frames of laid out lines. */
export function swingPlainly(
  laid: readonly (readonly Place[])[],
  { from, to, note }: { readonly from: number; readonly to: number; readonly note: number },
): number {
  const said = [0, 1, 2, 3].flatMap((h) => {
    const rows = laid
      .slice(from, to)
      .map((places) => nearPlainly(places, note + PARTIAL[h], 0.65))
      .filter((places) => powerIn(places) > 0)
    const lines = rows
      .flatMap((places) => {
        const most = maxOf(places.map(({ level }) => powerOf(level)))
        return places.filter(({ level }) => powerOf(level) > 0.03 * most)
      })
      .map((line) => ({
        beside: line.note - PARTIAL[h] - note,
        weight: Math.sqrt(powerOf(line.level)),
      }))
      .sort((a, b) => a.beside - b.beside)
    if (lines.length < 6 || rows.length < 0.5 * (to - from)) return []
    const all = lines.reduce((sum, { weight }) => sum + weight, 0)
    let sum = 0
    const upTo = lines.map(({ weight }) => (sum += weight / all))
    const [low, high] = [0.1, 0.9].map((share) => lines[upTo.findIndex((each) => each >= share)])
    const levels = rows.map((places) => dbOf(powerIn(places)))
    return [{ swing: high.beside - low.beside, level: middlePlainly(levels) }]
  })
  const loudest = maxOf(said.map(({ level }) => level))
  const some = said.filter(({ level }) => level > loudest - 35)
  return some.length > 0 ? Math.min(...some.map(({ swing }) => swing)) : 0
}

/** The value in the middle of some, each counting by its weight. */
function middleByWeight(some: readonly { value: number; weight: number }[]): number {
  const all = some.reduce((sum, { weight }) => sum + weight, 0)
  const sorted = [...some].sort((a, b) => a.value - b.value)
  let sum = 0
  return (sorted.find(({ weight }) => (sum += weight) >= 0.5 * all) ?? sorted[0]).value
}

/** How loud a tone is from frame to frame, by its partials. One that was given is held for the first `down` frames. */
export function coursePlainly(
  { frames, level, own, there }: Partials,
  mine: Float64Array,
  down?: number,
): Float64Array {
  const isGiven = down !== undefined
  const all = [...mine.keys()]
  const held = isGiven ? all.slice(0, Math.max(4, down)) : all
  const loudest = [...all].sort((a, b) => mine[b] - mine[a]).slice(0, 4)
  const meanOf = (row: Float64Array): number =>
    loudest.reduce((sum, x) => sum + row[x], 0) / loudest.length
  const partials = Array.from({ length: 8 }, (_, h) => {
    const [levels, isOwn, isThere] = [level, own, there].map((row) =>
      row.subarray(h * frames, (h + 1) * frames),
    )
    return { levels: Float64Array.from(levels), isOwn, isThere }
  })
  const sounds = held.filter((x) => partials.some(({ isThere }) => isThere[x])).length
  const known = partials
    .map((each) => {
      const { levels, isThere } = each
      const its = held.filter((x) => isThere[x]).map((x) => levels[x])
      const isKnown = isGiven
        ? its.length > 0 && its.length >= 0.4 * sounds
        : loudest.every((x) => isThere[x])
      const usual = isGiven ? quantilePlainly(its, 90) : meanOf(levels)
      return { ...each, usual: isKnown ? usual : -200 }
    })
    .filter(({ usual }) => usual > -150)
  const mostly = known.filter(
    ({ isOwn }) => held.filter((x) => isOwn[x]).length > 0.5 * held.length,
  )
  const use = mostly.length > 0 ? mostly : known
  if (use.length === 0) return mine
  const course = all.map((x) => {
    const some = use
      .filter(({ isOwn, isThere }) => x < held.length || !isThere[x] || isOwn[x])
      .map(({ levels, isThere, usual }) => ({
        value: isThere[x] ? levels[x] - usual : -45,
        weight: 10 ** (usual / 30),
      }))
    return some.length > 0 ? middleByWeight(some) : -45
  })
  const over = held.filter((x) => course[x] > -20).map((x) => mine[x] - course[x])
  if (isGiven && over.length === 0) return mine
  const base = isGiven ? middlePlainly(over) : meanOf(mine)
  return Float64Array.from(course, (each) => Math.min(each, 3) + base)
}

/** How high a tone is in some of its frames, by what each of its partials says on the whole. */
export function pitchPlainly(
  { frames, level, says, there }: Partials,
  { from, to }: { from: number; to: number },
  { said, weight, note }: { said: Float64Array; weight: Float64Array; note: number },
): number[] {
  const known = [...weight.keys()].filter((h) => weight[h] > 0)
  const agreeing = known.filter((h) => Math.abs(said[h] - note) < 0.1 + 0.0035 * (h + 1) ** 2)
  return Array.from({ length: to - from }, (_, x) => {
    const some = (agreeing.length > 0 ? agreeing : known)
      .map((h) => ({ h, at: h * frames + from + x }))
      .filter(({ at }) => there[at])
      .map(({ h, at }) => ({ by: says[at] - said[h], counts: weight[h] * 10 ** (level[at] / 40) }))
    const all = some.reduce((sum, { counts }) => sum + counts, 0)
    const sum = some.reduce((sum, { by, counts }) => sum + counts * by, 0)
    return all > 0 ? note + sum / Math.max(all, 1e-30) : note
  })
}

/** The middle of some numbers, and the value that so many hundredths of them lie under. */
export function middlePlainly(values: ArrayLike<number>): number {
  const sorted = Float64Array.from(values).sort()
  return 0.5 * (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1])
}

export function quantilePlainly(values: ArrayLike<number>, hundredths: number): number {
  const sorted = Float64Array.from(values).sort()
  const place = ((sorted.length - 1) * hundredths) / 100
  const under = Math.floor(place)
  const over = Math.min(under + 1, sorted.length - 1)
  return sorted[under] + (place - under) * (sorted[over] - sorted[under])
}

/** How much of a tone is lost where left and right come out of one speaker, in dB. */
export function lostPlainly(
  [left, right]: readonly Float32Array[],
  tone: { from: number; to: number; note: number; partials: ArrayLike<number> },
): number {
  const { from, to, note, partials } = tone
  let [apart, together] = [0, 0]
  for (const place of [0, 1, 2]) {
    const at = Math.round((from + ((to - from) * (place + 0.5)) / 3) * HOP) - 512
    for (let partial = 0; partial < 8; partial += 1) {
      const hz = hzOf(note + PARTIAL[partial])
      if (hz > HIGHEST_HZ || (partial > 0 && Number.isNaN(partials[partial]))) continue
      const turn = (2 * Math.PI * hz) / TONES_RATE
      let [re, im] = [1, 0]
      const sums = [0, 0, 0, 0]
      for (let n = Math.max(0, -at); n < Math.min(1024, left.length - at); n += 1) {
        const share = 0.5 - 0.5 * Math.cos((2 * Math.PI * (n + 1)) / 1025)
        const [l, r] = [left[at + n] * share, right[at + n] * share]
        ;[l * re, l * im, r * re, r * im].forEach((each, i) => (sums[i] += each))
        ;[re, im] = [
          re * Math.cos(turn) - im * Math.sin(turn),
          re * Math.sin(turn) + im * Math.cos(turn),
        ]
      }
      const [leftRe, leftIm, rightRe, rightIm] = sums
      const ear = earAt(hz)
      apart += (ear * (leftRe ** 2 + leftIm ** 2 + rightRe ** 2 + rightIm ** 2)) / 2
      together += (ear * ((leftRe + rightRe) ** 2 + (leftIm + rightIm) ** 2)) / 4
    }
  }
  if (apart === 0) return 0
  return Math.min(60, Math.max(0, 10 * Math.log10(apart / Math.max(together, 1e-30))))
}
