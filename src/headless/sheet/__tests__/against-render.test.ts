// A sheet is made without rendering anything, so here one is held against the
// render: wherever it says that a note is, the sound has that pitch, and it
// begins there.

import { afterAll, beforeAll, expect, test, vi } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { type PlanarAudio } from '../../../core/render/encode'
import { setAssetReader } from '../../../dsp/assets'
import { pieceOf, recording, STRICT, take } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { renderPiece } from '../../piece'
import { sheetOf } from '../piece'
import { type SheetNote } from '../types'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Eight beats at 120 BPM, each with a note of its own: C6 E6 G6 D6 F6 A6 B5 C7. */
const TUNE = [84, 88, 91, 86, 89, 93, 83, 96]
const LOOP = recording('a-phrase', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, key: { root: 0, mode: 'major' }, hits: false },
  takes: () =>
    Promise.resolve([
      take(4, (sec) => {
        const i = Math.floor(sec / 0.5)
        const inside = sec - i * 0.5
        const shape = Math.min(1, inside / 0.005, (0.5 - inside) / 0.02) * Math.exp(-2 * inside)
        const phase = 2 * Math.PI * hzOf(TUNE[i]) * inside
        return 0.3 * shape * (Math.sin(phase) + 0.4 * Math.sin(2 * phase))
      }),
    ]),
})

/** How much of a frequency there is from one second to another. */
function amountOf(
  { channels: [left], sampleRate }: PlanarAudio,
  hz: number,
  from: number,
  to: number,
) {
  const [first, last] = [from, to].map((sec) => Math.max(0, Math.round(sec * sampleRate)))
  const turn = (2 * Math.PI * hz) / sampleRate
  let [re, im] = [0, 0]
  for (let i = first; i < last; i += 1) {
    const window = Math.sin((Math.PI * (i - first + 0.5)) / (last - first)) ** 2
    re += left[i] * window * Math.cos(turn * i)
    im += left[i] * window * Math.sin(turn * i)
  }
  // Before the start of the sound there is nothing.
  return Math.hypot(re, im) / Math.max(1, last - first)
}

/** The pitch that is the strongest within two semitones of a note while that sounds. */
function pitchAt(audio: PlanarAudio, { note, atSec, durSec }: SheetNote): number {
  const within = [atSec + 0.15 * durSec, atSec + 0.85 * durSec] as const
  let [best, most] = [NaN, 0]
  for (let cents = -200; cents <= 200; cents += 5) {
    const amount = amountOf(audio, hzOf(note + cents / 100), ...within)
    if (amount > most) [best, most] = [note + cents / 100, amount]
  }
  return best
}

/** The notes of a piece at 100 BPM that plays this of the loop, and nothing else, with its render. */
async function both(play: JsonObject | string, more: JsonObject = {}) {
  const piece = await pieceOf(
    {
      ...{ tempo: 100, feel: STRICT, parts: { tune: LOOP.id } },
      ...{ sections: { A: { bars: 2, play: { tune: play } } }, ...more },
    },
    LOOP,
  )
  const { parts } = await sheetOf(piece)
  const { audio } = await renderPiece(piece, { sliceMs: 0 })
  return { audio, notes: parts[0].notes }
}

test.each<[string, JsonObject | string, JsonObject, number[]]>([
  // At 100 BPM a beat of it lasts for 0.6 s. The pieces are beats of the loop, in the order they are played in.
  ['pieces of it in another order', '4-6 0-1 7-8 | 2-4 5-7', {}, [89, 93, 84, 96, 91, 86, 93, 83]],
  ['a piece that is played backwards', '8-4 | 0-4', {}, [96, 83, 93, 89, 84, 88, 91, 86]],
  ['all of it in another key', { hold: true }, { key: 'D major' }, TUNE.map((note) => note + 2)],
  [
    'pieces that are moved by part of a semitone',
    { cut: '0-8', semitones: -3.4 },
    {},
    TUNE.map((note) => note - 3.4),
  ],
  // At half the speed it is an octave down, and what it plays in four beats lasts for eight.
  [
    'all of it at half its speed',
    { cut: '0-4 | 4-8', speed: 0.5 },
    {},
    [84, 88, 91, 86].map((note) => note - 12),
  ],
])('%s: every note is where the sheet has it, and as high', async (_, play, more, wanted) => {
  const { audio, notes } = await both(play, more)
  expect(notes.map(({ note }) => note)).toHaveLength(wanted.length)
  for (const [i, note] of notes.entries()) {
    const which = `${i}: ${note.note} at ${note.atSec}`
    // What the sheet says is what was cut, and what is heard is what it says: each to 10 cents.
    expect(Math.abs(note.note - wanted[i]), which).toBeLessThan(0.1)
    expect(Math.abs(pitchAt(audio, note) - note.note), which).toBeLessThan(0.1)
    // Nothing of it is there before it begins: a tenth of a second of either side is told apart.
    const hz = hzOf(note.note)
    const before = amountOf(audio, hz, note.atSec - 0.12, note.atSec - 0.02)
    const after = amountOf(audio, hz, note.atSec + 0.02, note.atSec + 0.12)
    expect(after, which).toBeGreaterThan(4 * before)
  }
})
