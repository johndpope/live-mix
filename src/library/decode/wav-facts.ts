// What a WAV file says beside its samples. Each chunk read here has a layout
// that its makers published or that several readers agree on.

import { type FileFacts } from '../types'
import { Bytes, chunksFrom } from './bytes'
import {
  type GatheredFacts,
  MOST_MARKERS,
  addText,
  asBeats,
  asMeter,
  asNote,
  asTempo,
  readText,
} from './facts'

// The texts of an INFO list that say what a sound is: its title, its subject,
// a comment, its kind and its keywords. The others name people and programs.
const TELLING_TEXTS: ReadonlySet<string> = new Set(['INAM', 'ISBJ', 'ICMT', 'IGNR', 'IKEY'])

/** The chunks of a WAV file that facts are read from, by id, a LIST by its kind as well. */
export type WavChunks = ReadonlyMap<string, Uint8Array>

/** Everything a WAV file says of itself in the chunks that were found. */
export function wavFacts(chunks: WavChunks, frames: number, little: boolean): FileFacts {
  const open = (id: string, least: number): Bytes | undefined => {
    const body = chunks.get(id)
    return body && body.length >= least ? new Bytes(body, little) : undefined
  }
  const facts: GatheredFacts = {}
  const instrument = open('inst', 7)
  if (instrument) readInstrument(instrument, facts)
  const sampler = open('smpl', 36)
  if (sampler) readSampler(sampler, frames, facts)
  const acid = open('acid', 24)
  if (acid) readAcid(acid, facts)
  const cue = open('cue ', 4)
  if (cue) readMarkers(cue, labelsOf(chunks.get('LIST adtl'), little), frames, facts)
  for (const { id, body } of chunksFrom(chunks.get('LIST INFO') ?? new Uint8Array(0), 0, little)) {
    if (TELLING_TEXTS.has(id)) addText(facts, readText(body))
  }
  const described = chunks.get('bext')
  // The description is the first 256 bytes of a long record of who, when and where.
  if (described) addText(facts, readText(described.subarray(0, 256)))
  return facts
}

function readInstrument(chunk: Bytes, facts: GatheredFacts): void {
  const note = asNote(chunk.u8())
  if (note === undefined) return
  facts.rootNote = note
  // It says how far a player has to raise the sound, which is how far it lies under its note.
  const tune = chunk.i8()
  if (tune !== 0) facts.fineCents = -tune
}

function readSampler(chunk: Bytes, frames: number, facts: GatheredFacts): void {
  chunk.skip(12)
  const note = asNote(chunk.u32())
  const fraction = chunk.u32()
  chunk.skip(8)
  const loops = chunk.u32()
  chunk.skip(4)
  if (note !== undefined) {
    facts.rootNote = note
    delete facts.fineCents
    if (fraction > 0) facts.fineCents = Math.round((fraction / 2 ** 32) * 1e4) / 100
  }
  if (loops === 0 || chunk.left < 24) return
  chunk.skip(8)
  const startFrame = chunk.u32()
  // The last frame named is played too. Some writers name the one after it, at the very end.
  const endFrame = chunk.u32() + 1
  if (startFrame < endFrame - 1 && endFrame <= frames + 1) {
    facts.loop = { startFrame, endFrame: Math.min(endFrame, frames) }
  }
}

function readAcid(chunk: Bytes, facts: GatheredFacts): void {
  const flags = chunk.u32()
  const note = asNote(chunk.u16())
  chunk.skip(6)
  const beats = asBeats(chunk.u32())
  const unit = chunk.u16()
  const meter = asMeter(chunk.u16(), unit)
  const tempo = asTempo(chunk.f32())
  facts.oneShot = (flags & 1) !== 0
  // A sampler chunk says 60 when nobody set a note, so a note that was set here goes before it.
  const unset = facts.rootNote === undefined || (facts.rootNote === 60 && !facts.fineCents)
  if ((flags & 2) !== 0 && note !== undefined && unset) facts.rootNote = note
  if (beats !== undefined) facts.beats = beats
  if (meter) facts.meter = meter
  if (tempo !== undefined) facts.tempo = tempo
}

/** The names of markers, by the number a marker has. */
function labelsOf(list: Uint8Array | undefined, little: boolean): Map<number, string> {
  const labels = new Map<number, string>()
  for (const { id, body } of chunksFrom(list ?? new Uint8Array(0), 0, little)) {
    if (labels.size >= MOST_MARKERS) break
    if (id !== 'labl' || body.length < 5) continue
    labels.set(new Bytes(body, little).u32(), readText(body.subarray(4)))
  }
  return labels
}

function readMarkers(
  chunk: Bytes,
  labels: ReadonlyMap<number, string>,
  frames: number,
  facts: GatheredFacts,
): void {
  const markers: { frame: number; name?: string }[] = []
  const count = Math.min(chunk.u32(), MOST_MARKERS)
  for (let i = 0; i < count && chunk.left >= 24; i += 1) {
    const id = chunk.u32()
    chunk.skip(16)
    const frame = chunk.u32()
    const name = labels.get(id)
    if (frame <= frames) markers.push(name ? { frame, name } : { frame })
  }
  if (markers.length > 0) facts.markers = markers.sort((a, b) => a.frame - b.frame)
}
