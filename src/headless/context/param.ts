// The timeline of one audio parameter, as the Web Audio standard defines it:
// a list of events in time, read at the time of each frame. Nothing here
// knows of nodes or of the render around it: it is handed a clock.
//
// Read once a block by `update`, which says whether the block is one value
// throughout (most are) or fills `values` with one for each frame.

/** Frames in one block of a render. */
export const BLOCK_FRAMES = 128

/** What a parameter reads of the context it belongs to. */
export interface ParamClock {
  readonly sampleRate: number
  /** The first frame of the block that is rendered next. */
  readonly currentFrame: number
}

/** An output that moves a parameter: what it gave for the block at hand, mixed to one channel. */
export interface ParamSource {
  /** Adds this source's block to `sum`. False when it was silent and nothing was added. */
  addMono(sum: Float32Array): boolean
}

export interface ParamOptions {
  value: number
  min?: number
  max?: number
  /** `k-rate` reads one value for a whole block. */
  rate?: AutomationRate
}

interface SetEvent {
  kind: 'set' | 'linear' | 'exponential'
  time: number
  value: number
}

interface TargetEvent {
  kind: 'target'
  time: number
  value: number
  timeConstant: number
  /** The value it starts from, once worked out. */
  from?: number
}

interface CurveEvent {
  kind: 'curve'
  time: number
  values: Float32Array
  /** How long the whole curve takes. */
  duration: number
  /** Where it stops: its end, or an earlier time it was cut at. */
  until: number
}

type ParamEvent = SetEvent | TargetEvent | CurveEvent

const MOST = 3.4028234663852886e38

/** Raises the standard's errors for a time that is none. `name` is what was called with it. */
export function assertTime(name: string, time: number): void {
  if (!Number.isFinite(time)) throw new TypeError(`${name}: the time must be a number, got ${time}`)
  if (time < 0) throw new RangeError(`${name}: the time must not be negative, got ${time}`)
}

function assertValue(name: string, value: number): void {
  if (!Number.isFinite(value)) {
    throw new TypeError(`${name}: the value must be a number, got ${value}`)
  }
}

/** The first frame that is at or after `time`. */
export function frameAtOrAfter(time: number, sampleRate: number): number {
  let frame = Math.ceil(time * sampleRate)
  // A time made from a frame can land a hair past it when it is multiplied back.
  while (frame > 0 && (frame - 1) / sampleRate >= time) frame -= 1
  while (frame / sampleRate < time) frame += 1
  return frame
}

function curveValue(event: CurveEvent, time: number): number {
  const { values } = event
  const last = values.length - 1
  const position = ((time - event.time) / event.duration) * last
  if (!(position > 0)) return values[0]
  const index = Math.floor(position)
  if (index >= last) return values[last]
  return values[index] + (values[index + 1] - values[index]) * (position - index)
}

function isRamp(event: ParamEvent | undefined): event is SetEvent {
  return event !== undefined && (event.kind === 'linear' || event.kind === 'exponential')
}

/** Whether it is a target whose start is still to be worked out. */
function isUnread(event: ParamEvent): boolean {
  return event.kind === 'target' && event.from === undefined
}

export class HeadlessParam {
  readonly defaultValue: number
  readonly minValue: number
  readonly maxValue: number
  automationRate: AutomationRate

  /** True when the block last read is one value throughout: `first`. */
  constant = true
  /** The value at the block's first frame. */
  first: number
  /** One value for each frame of the block last read, filled only when it is not `constant`. */
  readonly values = new Float32Array(BLOCK_FRAMES)

  private readonly events: ParamEvent[] = []
  /** The curves among them, which nothing else may be written over. */
  private curves: CurveEvent[] = []
  private readonly inputs = new Set<ParamSource>()
  private readonly sum = new Float32Array(BLOCK_FRAMES)
  /** The value where no event reaches: the default, the one set by hand, or the last before every event was taken away. */
  private held: number
  /** The frame at which `held` was set by hand. */
  private heldAt = 0
  /** The event that holds at the block last read, by its place in `events`, or -1. */
  private at = -1

  constructor(
    private readonly clock: ParamClock,
    options: ParamOptions,
  ) {
    this.defaultValue = Math.fround(options.value)
    this.minValue = options.min ?? -MOST
    this.maxValue = options.max ?? MOST
    this.automationRate = options.rate ?? 'a-rate'
    this.held = this.defaultValue
    this.first = this.defaultValue
  }

  // ---------------------------------------------------------------- what a host calls

  /** The value at the start of the block rendered last, or the one set by hand since. */
  get value(): number {
    const { currentFrame, sampleRate } = this.clock
    if (currentFrame === this.heldAt || this.events.length === 0) return this.held
    return Math.fround(this.valueAt((currentFrame - BLOCK_FRAMES) / sampleRate))
  }

  set value(value: number) {
    assertValue('value', value)
    const within = this.clamp(value)
    this.setValueAtTime(within, this.now())
    this.held = within
    this.heldAt = this.clock.currentFrame
  }

  setValueAtTime(value: number, startTime: number): this {
    assertValue('setValueAtTime', value)
    assertTime('setValueAtTime', startTime)
    this.insert('setValueAtTime', {
      kind: 'set',
      time: this.notBeforeNow(startTime),
      value: Math.fround(value),
    })
    return this
  }

  linearRampToValueAtTime(value: number, endTime: number): this {
    assertValue('linearRampToValueAtTime', value)
    assertTime('linearRampToValueAtTime', endTime)
    this.ramp('linearRampToValueAtTime', 'linear', value, endTime)
    return this
  }

  exponentialRampToValueAtTime(value: number, endTime: number): this {
    assertValue('exponentialRampToValueAtTime', value)
    if (Math.fround(value) === 0) {
      throw new RangeError('exponentialRampToValueAtTime: the value must not be 0')
    }
    assertTime('exponentialRampToValueAtTime', endTime)
    this.ramp('exponentialRampToValueAtTime', 'exponential', value, endTime)
    return this
  }

  setTargetAtTime(target: number, startTime: number, timeConstant: number): this {
    assertValue('setTargetAtTime', target)
    assertTime('setTargetAtTime', startTime)
    assertTime('setTargetAtTime', timeConstant)
    this.insert('setTargetAtTime', {
      kind: 'target',
      time: this.notBeforeNow(startTime),
      value: Math.fround(target),
      timeConstant,
    })
    return this
  }

  setValueCurveAtTime(
    values: Float32Array | readonly number[],
    startTime: number,
    duration: number,
  ): this {
    if (values.length < 2) {
      throw new DOMException(
        `setValueCurveAtTime: a curve needs two values or more, got ${values.length}`,
        'InvalidStateError',
      )
    }
    const copy = Float32Array.from(values)
    for (const value of copy) assertValue('setValueCurveAtTime', value)
    assertTime('setValueCurveAtTime', startTime)
    if (!(duration > 0) || !Number.isFinite(duration)) {
      throw new RangeError(
        `setValueCurveAtTime: the duration must be more than 0 seconds, got ${duration}`,
      )
    }
    const time = this.notBeforeNow(startTime)
    const until = time + duration
    for (const event of this.events) {
      if (event.time > time && event.time < until) {
        throw new DOMException(
          `setValueCurveAtTime: the curve from ${time} to ${until} s lies over an event at ${event.time} s`,
          'NotSupportedError',
        )
      }
    }
    this.insert('setValueCurveAtTime', { kind: 'curve', time, values: copy, duration, until })
    return this
  }

  cancelScheduledValues(cancelTime: number): this {
    assertTime('cancelScheduledValues', cancelTime)
    const time = this.notBeforeNow(cancelTime)
    const from = this.events.findIndex(
      // A curve under way is taken away whole.
      (event) => event.time >= time || (event.kind === 'curve' && event.until > time),
    )
    if (from >= 0) this.cut(from)
    return this
  }

  cancelAndHoldAtTime(cancelTime: number): this {
    assertTime('cancelAndHoldAtTime', cancelTime)
    const time = this.notBeforeNow(cancelTime)
    const next = this.events.findIndex((event) => event.time > time)
    const before = this.events[next < 0 ? this.events.length - 1 : next - 1]
    const ramp = next < 0 ? undefined : this.events[next]
    if (isRamp(ramp)) {
      // The same ramp, ending here with the value it has reached.
      const value = this.valueAt(time)
      this.cut(next)
      this.events.push({ kind: ramp.kind, time, value })
      if (before?.kind === 'curve' && time < before.until) before.until = time
      return this
    }
    const value = before?.kind === 'target' ? this.valueAt(time) : 0
    if (next >= 0) this.cut(next)
    if (before?.kind === 'target') this.events.push({ kind: 'set', time, value })
    else if (before?.kind === 'curve' && time < before.until) before.until = time
    return this
  }

  // ---------------------------------------------------------------- what a render calls

  connectInput(source: ParamSource): void {
    this.inputs.add(source)
  }

  disconnectInput(source: ParamSource): void {
    this.inputs.delete(source)
  }

  /** The outputs that move this parameter. */
  get sources(): ReadonlySet<ParamSource> {
    return this.inputs
  }

  /** Reads the block at the clock's frame into `constant`, `first` and `values`. */
  update(): void {
    const { currentFrame, sampleRate } = this.clock
    const moved = this.inputs.size > 0 && this.mixInputs()
    const index = this.reach(currentFrame / sampleRate)
    const first = Math.fround(this.valueIn(index, currentFrame / sampleRate))

    if (this.automationRate === 'k-rate') {
      this.constant = true
      this.first = this.computed(moved ? first + this.sum[0] : first)
      return
    }
    const still = this.isStill(index, first)
    if (still && !moved) {
      this.constant = true
      this.first = this.computed(first)
      return
    }
    const { values, sum } = this
    if (still) values.fill(first)
    else this.read(index)
    if (moved) for (let i = 0; i < BLOCK_FRAMES; i += 1) values[i] += sum[i]
    for (let i = 0; i < BLOCK_FRAMES; i += 1) values[i] = this.computed(values[i])
    this.constant = false
    this.first = values[0]
  }

  // ---------------------------------------------------------------- the list of events

  private now(): number {
    return this.clock.currentFrame / this.clock.sampleRate
  }

  private notBeforeNow(time: number): number {
    return Math.max(time, this.now())
  }

  private clamp(value: number): number {
    return Math.fround(Math.min(this.maxValue, Math.max(this.minValue, value)))
  }

  private computed(value: number): number {
    if (Number.isNaN(value)) return this.defaultValue
    return this.clamp(value)
  }

  private ramp(name: string, kind: 'linear' | 'exponential', value: number, endTime: number): void {
    const now = this.now()
    const time = Math.max(endTime, now)
    let index = this.events.length
    while (index > 0 && this.events[index - 1].time > time) index -= 1
    const before = this.events[index - 1]
    if (before === undefined) {
      // With nothing before it, it starts from the value of now.
      const held = this.value
      this.insert(name, { kind: 'set', time: now, value: held })
    } else if (before.kind === 'target' && before.time < now) {
      // A target under way is left where it has got to.
      const reached = this.valueAt(now)
      this.insert(name, { kind: 'set', time: now, value: reached })
    }
    this.insert(name, { kind, time, value: Math.fround(value) })
  }

  private insert(name: string, event: ParamEvent): void {
    const { events } = this
    // A curve may start where another event already is, and nothing may be put over it after.
    for (const { time, until } of this.curves) {
      if (event.time >= time && event.time < until) {
        throw new DOMException(
          `${name}: ${event.time} s is inside the curve from ${time} to ${until} s`,
          'NotSupportedError',
        )
      }
    }
    if (event.kind === 'curve') this.curves.push(event)
    let index = events.length
    while (index > 0 && events[index - 1].time > event.time) index -= 1
    // One of the same kind at the same time is replaced. Not a ramp: the value goes to the end
    // of the first, and jumps from there to the end of the next.
    const same = events[index - 1]
    if (same?.time === event.time && same.kind === event.kind && !isRamp(event)) {
      events[index - 1] = event
      index -= 1
    } else {
      events.splice(index, 0, event)
    }
    this.forget(index)
  }

  /** Takes away every event from `index` on. With none left, the value stays where it was. */
  private cut(index: number): void {
    if (index === 0) this.held = this.value
    this.events.length = index
    this.curves = this.curves.filter((curve) => this.events.includes(curve))
    this.forget(index)
  }

  /** What was worked out from the list before `index` changed is worked out again. */
  private forget(index: number): void {
    for (let i = index; i < this.events.length; i += 1) {
      const event = this.events[i]
      if (event.kind === 'target') event.from = undefined
    }
    this.at = Math.min(this.at, index - 1)
  }

  // ---------------------------------------------------------------- reading it

  /** The value the events give at `time`, before inputs and limits. */
  private valueAt(time: number): number {
    const { events } = this
    let index = events.length - 1
    while (index >= 0 && events[index].time > time) index -= 1
    return this.valueIn(index, time)
  }

  /** The value at `time`, which is at or after event `index` and before the next. */
  private valueIn(index: number, time: number): number {
    const event = this.events[index]
    const next = this.events[index + 1]
    // A ramp after a curve waits for the curve's end.
    if (event?.kind === 'curve' && time < event.until) return curveValue(event, time)
    if (isRamp(next)) {
      const from = this.rampStart(index)
      const span = next.time - from.time
      const x = span > 0 ? (time - from.time) / span : 1
      if (next.kind === 'linear') return from.value + (next.value - from.value) * x
      if (from.value * next.value <= 0) return from.value
      return from.value * Math.pow(next.value / from.value, x)
    }
    if (event === undefined) return this.held
    if (event.kind === 'curve') return curveValue(event, event.until)
    if (event.kind !== 'target' || event.timeConstant === 0) return event.value
    const away = this.targetStart(index) - event.value
    return event.value + away * Math.exp(-(time - event.time) / event.timeConstant)
  }

  /** Where the ramp that follows event `index` sets out from. */
  private rampStart(index: number): { time: number; value: number } {
    const event = this.events[index]
    if (event === undefined) return { time: 0, value: this.held }
    if (event.kind === 'target') {
      // A ramp takes the place of a target that has not begun.
      return { time: event.time, value: this.targetStart(index) }
    }
    if (event.kind === 'curve') {
      return { time: event.until, value: curveValue(event, event.until) }
    }
    return { time: event.time, value: event.value }
  }

  /**
   * The value a target sets out from: the one just before it. Where that is a target too, its own
   * start comes first, and so on back to one that is known. They are gone through in turn and not
   * each from within the next: thousands can be written before the first of them is read.
   */
  private targetStart(index: number): number {
    const { events } = this
    let first = index
    while (first > 0 && isUnread(events[first])) first -= 1
    for (let i = first; i <= index; i += 1) {
      const event = events[i]
      if (event.kind === 'target') event.from ??= this.valueIn(i - 1, event.time)
    }
    return (events[index] as TargetEvent).from ?? 0
  }

  /** The last event at or before `time`, by its place, or -1. A render only ever asks for later times. */
  private reach(time: number): number {
    const { events } = this
    while (this.at + 1 < events.length && events[this.at + 1].time <= time) this.at += 1
    return this.at
  }

  /** Whether the block that starts under event `index`, at `first`, is that value to its end. */
  private isStill(index: number, first: number): boolean {
    const { currentFrame, sampleRate } = this.clock
    const end = (currentFrame + BLOCK_FRAMES - 1) / sampleRate
    const event = this.events[index]
    const next = this.events[index + 1]
    if ((next?.time ?? Infinity) <= end) return false
    // A curve can turn and come back. Every other kind goes one way, so equal ends are an equal middle.
    if (event?.kind === 'curve' && currentFrame / sampleRate < event.until) return false
    return Math.fround(this.valueIn(index, end)) === first
  }

  /** Reads one value for each frame of the block, which starts under event `index`, into `values`. */
  private read(index: number): void {
    const { currentFrame, sampleRate } = this.clock
    let under = index
    let from = 0
    while (from < BLOCK_FRAMES) {
      const event = this.events[under]
      const curving = event?.kind === 'curve' && (currentFrame + from) / sampleRate < event.until
      const edge = curving ? event.until : this.events[under + 1]?.time
      const to =
        edge === undefined
          ? BLOCK_FRAMES
          : Math.min(BLOCK_FRAMES, frameAtOrAfter(edge, sampleRate) - currentFrame)
      if (to > from) {
        this.fill(under, currentFrame, from, to, sampleRate)
        from = to
      }
      if (!curving) under += 1
    }
  }

  /** Fills `values[from..to)` from event `index`, which holds for all of them. */
  private fill(index: number, frame: number, from: number, to: number, sampleRate: number): void {
    const { values } = this
    const event = this.events[index]
    const next = this.events[index + 1]
    const time = (frame + from) / sampleRate
    let value = this.valueIn(index, time)
    if (event?.kind === 'curve' && time < event.until) {
      for (let i = from; i < to; i += 1) values[i] = curveValue(event, (frame + i) / sampleRate)
      return
    }
    if (isRamp(next)) {
      const origin = this.rampStart(index)
      const frames = (next.time - origin.time) * sampleRate
      if (next.kind === 'linear') {
        const step = (next.value - origin.value) / frames
        for (let i = from; i < to; i += 1) values[i] = value + step * (i - from)
        return
      }
      const ratio =
        origin.value * next.value > 0 ? Math.pow(next.value / origin.value, 1 / frames) : 1
      for (let i = from; i < to; i += 1) {
        values[i] = value
        value *= ratio
      }
      return
    }
    if (event?.kind === 'target' && event.timeConstant > 0) {
      const ratio = Math.exp(-1 / (event.timeConstant * sampleRate))
      let away = value - event.value
      for (let i = from; i < to; i += 1) {
        values[i] = event.value + away
        away *= ratio
      }
      return
    }
    values.fill(value, from, to)
  }

  /** Mixes what is connected to one channel in `sum`. False when all of it was silent. */
  private mixInputs(): boolean {
    this.sum.fill(0)
    let any = false
    for (const source of this.inputs) any = source.addMono(this.sum) || any
    return any
  }
}
