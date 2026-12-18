// Sound held in memory, as the Web Audio standard's `AudioBuffer`.

function assertChannel(buffer: HeadlessBuffer, channel: number): void {
  if (!(channel >= 0 && channel < buffer.numberOfChannels)) {
    throw new DOMException(
      `channel ${channel} of a buffer with ${buffer.numberOfChannels}`,
      'IndexSizeError',
    )
  }
}

export class HeadlessBuffer {
  readonly numberOfChannels: number
  readonly length: number
  readonly sampleRate: number
  private readonly channels: Float32Array[]

  constructor(options: {
    numberOfChannels?: number
    length: number
    sampleRate: number
    /** The samples themselves, one array a channel, taken as they are and not copied. */
    channels?: Float32Array[]
  }) {
    const { length, sampleRate } = options
    const count = options.channels?.length ?? options.numberOfChannels ?? 1
    const whole = Number.isInteger(count) && Number.isInteger(length)
    if (!(whole && length > 0 && count > 0 && sampleRate > 0)) {
      throw new DOMException(
        `a buffer needs a channel, a frame and a rate, got ${count} channels of ${length} frames at ${sampleRate} Hz`,
        'NotSupportedError',
      )
    }
    this.numberOfChannels = count
    this.length = length
    this.sampleRate = sampleRate
    this.channels =
      options.channels ?? Array.from({ length: count }, () => new Float32Array(length))
  }

  get duration(): number {
    return this.length / this.sampleRate
  }

  getChannelData(channel: number): Float32Array {
    assertChannel(this, channel)
    return this.channels[channel]
  }

  copyFromChannel(destination: Float32Array, channel: number, start = 0): void {
    assertChannel(this, channel)
    destination.set(this.channels[channel].subarray(start, start + destination.length))
  }

  copyToChannel(source: Float32Array, channel: number, start = 0): void {
    assertChannel(this, channel)
    const room = this.channels[channel].subarray(start)
    room.set(source.subarray(0, room.length))
  }
}
