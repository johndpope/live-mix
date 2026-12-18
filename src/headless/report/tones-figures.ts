// The figures that the search for tones reckons with: notes and frequencies,
// power and dB, and the middle of a row of numbers.

/** Where the partials of a tone lie over it, in half steps: 0, 12, 19.02 and on. */
export const PARTIAL = Float64Array.from({ length: 24 }, (_, i) => 12 * Math.log2(i + 1))

/** The level of what is not there, in dB. */
export const NOTHING = -200

export const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** The note of a frequency, with its fraction. */
export const noteAt = (hz: number): number => 69 + 12 * Math.log2(Math.max(hz, 1e-9) / 440)

export const dbOf = (power: number): number => 10 * Math.log10(Math.max(power, 1e-20))
export const powerOf = (db: number): number => 10 ** (db / 10)

/** The nearest whole number, and of two that are as near the even one. */
export function toEven(value: number): number {
  const near = Math.round(value)
  return near - value === 0.5 && near % 2 !== 0 ? near - 1 : near
}

/** `value` going round: 0 or more, and under `round`. */
export const around = (value: number, round = 12): number =>
  value - round * Math.floor(value / round)

const few = new Float64Array(64)
let many = new Float64Array(1024)

/**
 * Some numbers, in order as far as it is asked for: at `place` and right after
 * it stands what would stand there if all of them were in order. They stand
 * there until the next ones are asked.
 */
function inOrderAt(
  values: ArrayLike<number>,
  from: number,
  count: number,
  place: number,
): Float64Array {
  if (count > many.length) many = new Float64Array(2 * count)
  const row = many
  let isAny = false
  for (let i = 0; i < count; i += 1) {
    row[i] = values[from + i]
    if (Number.isNaN(row[i])) isAny = true
  }
  // What is no number comes after all that are.
  if (isAny) row.subarray(0, count).sort()
  for (let low = 0, high = isAny ? 0 : count - 1; low < high;) {
    const parts = row[place]
    let up = low
    let down = high
    while (up <= down) {
      while (row[up] < parts) up += 1
      while (row[down] > parts) down -= 1
      if (up > down) break
      const under = row[down]
      row[down] = row[up]
      row[up] = under
      up += 1
      down -= 1
    }
    if (down < place) low = up
    if (up > place) high = down
  }
  let next = place + 1
  for (let i = next + 1; i < count; i += 1) if (row[i] < row[next]) next = i
  if (next < count) {
    const over = row[next]
    row[next] = row[place + 1]
    row[place + 1] = over
  }
  return row
}

/** The middle of some numbers, halfway between the two middle ones where their count is even. NaN of none. */
export function middle(values: ArrayLike<number>, from = 0, to = values.length): number {
  const count = to - from
  if (count <= 0) return NaN
  let sorted: Float64Array = few
  if (count <= few.length) {
    for (let i = 0; i < count; i += 1) {
      const value = values[from + i]
      let at = i
      while (at > 0 && few[at - 1] > value) {
        few[at] = few[at - 1]
        at -= 1
      }
      few[at] = value
    }
  } else sorted = inOrderAt(values, from, count, (count - 1) >> 1)
  return 0.5 * (sorted[(count - 1) >> 1] + sorted[count >> 1])
}

/** The value that `hundredths` of the numbers lie under. */
export function quantile(
  values: ArrayLike<number>,
  hundredths: number,
  from = 0,
  to = values.length,
): number {
  const count = to - from
  if (count <= 0) return NaN
  const place = ((count - 1) * hundredths) / 100
  const under = Math.floor(place)
  const over = Math.min(under + 1, count - 1)
  const sorted = inOrderAt(values, from, count, under)
  return sorted[under] + (place - under) * (sorted[over] - sorted[under])
}

export function mean(values: ArrayLike<number>, from = 0, to = values.length): number {
  let sum = 0
  for (let i = from; i < to; i += 1) sum += values[i]
  return sum / (to - from)
}

/** The highest of some numbers, and -Infinity of none. */
export function maxOf(values: ArrayLike<number>, from = 0, to = values.length): number {
  let most = -Infinity
  for (let i = from; i < to; i += 1) if (values[i] > most) most = values[i]
  return most
}

/** A row of numbers that grows. */
export class Row {
  private values: Float64Array = new Float64Array(1024)
  length = 0

  push(value: number): void {
    if (this.length === this.values.length) {
      const more = new Float64Array(2 * this.length)
      more.set(this.values)
      this.values = more
    }
    this.values[this.length] = value
    this.length += 1
  }

  /** Begins anew. */
  clear(): void {
    this.length = 0
  }

  /** What was written so far is at the front of this. */
  get all(): Float64Array {
    return this.values
  }

  /** The middle of what was written, and the value that `hundredths` of it lie under. */
  middle(): number {
    return middle(this.values, 0, this.length)
  }

  quantile(hundredths: number): number {
    return quantile(this.values, hundredths, 0, this.length)
  }

  done(): Float64Array {
    return this.values.subarray(0, this.length)
  }
}
