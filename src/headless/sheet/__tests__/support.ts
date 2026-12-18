// Sheets that are written down for a test, and what is in the bytes of a MIDI
// file, read by the standard and not by the code that writes them.

import { type Sheet, type SheetNote, type SheetPart, type SheetSection } from '../types'

export const section = (more: Partial<SheetSection> = {}): SheetSection => ({
  ...{ name: 'A', bar: 1, bars: 2, beat: 0, beats: 8, beatsPerBar: 4 },
  ...{ atSec: 0, durSec: 4, tempo: [120, 120], chords: [] },
  ...more,
})

/** A note at a beat for so many, at 120 beats a minute. */
export const note = (
  beat: number,
  beats: number,
  pitch: number,
  more: Partial<SheetNote> = {},
): SheetNote => ({
  ...{ beat, beats, atSec: beat / 2, durSec: beats / 2, note: pitch, strength: 0.72, sure: 1 },
  from: { is: 'written', key: Math.round(pitch), beat },
  ...more,
})

export const part = (more: Partial<SheetPart> = {}): SheetPart => ({
  ...{ name: 'keys', sound: { id: 'piano', name: 'Piano' }, sure: 1 },
  ...{ notes: [], chords: [], strokes: [] },
  ...more,
})

export const sheet = (more: Partial<Sheet> = {}): Sheet => ({
  ...{ title: 'Two bars', seconds: 4, beats: 8, pickup: 0, loop: false },
  ...{ sections: [section()], parts: [part()] },
  ...more,
})

export interface MidiEvent {
  /** Ticks from the start. */
  readonly at: number
  /** The first byte of a message on a channel, or 0xff. */
  readonly status: number
  /** Of what is no message on a channel. */
  readonly kind?: number
  readonly bytes: readonly number[]
  readonly text?: string
}

export interface MidiRead {
  readonly format: number
  readonly division: number
  readonly tracks: readonly (readonly MidiEvent[])[]
}

/** The first half of the first byte of a controller that is moved, and which of them is the sustain pedal. */
const CONTROLLER = 11
const SUSTAIN = 64

/** Reads a standard MIDI file as its specification has it. */
export function readMidi(file: Uint8Array): MidiRead {
  let at = 0
  const take = (count: number): number[] => {
    if (at + count > file.length) throw new Error('the file ends too soon')
    const bytes = [...file.subarray(at, at + count)]
    at += count
    return bytes
  }
  const number = (count: number): number => take(count).reduce((sum, byte) => sum * 256 + byte, 0)
  const varying = (): number => {
    let value = 0
    for (;;) {
      const [byte] = take(1)
      value = value * 128 + (byte & 0x7f)
      if (byte < 0x80) return value
    }
  }
  const word = (): string => String.fromCharCode(...take(4))
  if (word() !== 'MThd' || number(4) !== 6) throw new Error('no header')
  const [format, count, division] = [number(2), number(2), number(2)]
  const tracks = Array.from({ length: count }, () => {
    if (word() !== 'MTrk') throw new Error('no track')
    const length = number(4)
    const end = at + length
    const events: MidiEvent[] = []
    let ticks = 0
    while (at < end) {
      ticks += varying()
      const [status] = take(1)
      if (status === 0xff) {
        const [kind] = take(1)
        const bytes = take(varying())
        const text = new TextDecoder().decode(new Uint8Array(bytes))
        events.push({ at: ticks, status, kind, bytes, ...(kind < 0x10 && { text }) })
      } else {
        // No message of a channel is in these files but the two that a note is made of and that of a controller.
        if (![8, 9, CONTROLLER].includes(status >> 4)) throw new Error(`a status of ${status}`)
        events.push({ at: ticks, status, bytes: take(2) })
      }
    }
    if (at !== end || events.at(-1)?.kind !== 0x2f) throw new Error('a track has no end')
    return events
  })
  if (at !== file.length) throw new Error('there is something after the last track')
  return { format, division, tracks }
}

/** The notes of a track: when each begins and ends in ticks, its key, how hard, and its channel from 1. */
export function notesIn(events: readonly MidiEvent[]): number[][] {
  const open = new Map<number, number[]>()
  const notes: number[][] = []
  for (const { at, status, bytes } of events) {
    if (status >= 0xf0 || status >> 4 === CONTROLLER) continue
    const [key, velocity] = bytes
    const isOn = status >> 4 === 9 && velocity > 0
    const before = open.get(key)
    if (isOn) {
      if (before) throw new Error(`key ${key} is struck while it is down`)
      const struck = [at, NaN, key, velocity, (status & 15) + 1]
      open.set(key, struck)
      notes.push(struck)
    } else {
      if (!before) throw new Error(`key ${key} is let go and was not struck`)
      before[1] = at
      open.delete(key)
    }
  }
  if (open.size > 0) throw new Error('a note never ends')
  return notes
}

/** What the sustain pedal of a track does: when in ticks, how far down it is from 0 to 127, and its channel from 1. */
export const pedalIn = (events: readonly MidiEvent[]): number[][] =>
  events.flatMap(({ at, status, bytes: [which, depth] }) =>
    status >> 4 === CONTROLLER && which === SUSTAIN ? [[at, depth, (status & 15) + 1]] : [],
  )

/** The seconds of a tick, by the tempi of the first track. */
export function secondsAt({ tracks, division }: MidiRead, tick: number): number {
  let [seconds, from, each] = [0, 0, 500_000]
  for (const { at, kind, bytes } of tracks[0]) {
    if (kind !== 0x51 || at >= tick) continue
    seconds += ((at - from) * each) / division / 1e6
    from = at
    each = bytes[0] * 65_536 + bytes[1] * 256 + bytes[2]
  }
  return seconds + ((tick - from) * each) / division / 1e6
}
