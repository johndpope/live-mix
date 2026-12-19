// The drums of a recording as plain data: which there are, how often each is
// struck, and which stroke of each a kit can be made of.

import { describe, expect, it } from 'vitest'

import { type DrumHeard, type Playing, type StrokeHeard } from '../../playing/types'
import { drumsAlone, drumsCounted } from '../drums-heard'

const stroke = (
  atSec: number,
  drums: readonly DrumHeard[],
  { rings = 0.2, sure = 0.9 } = {},
): StrokeHeard => ({
  ...{ atSec, endSec: atSec + rings, drums, sure },
  ...{ levelDb: 0, drumsDb: drums.map(() => 0) },
})

const playing = (over: Partial<Playing>): Playing => ({
  ...{ version: 1, kind: 'strokes', sure: 0.9, key: null },
  ...{ notes: [], chords: [], strokes: [], phrases: [], ...over },
})

const note = (atSec: number, endSec: number) => ({ atSec, endSec, note: 40, levelDb: 0, sure: 0.9 })

describe('the drums that are heard in a recording', () => {
  it('are counted by their kinds, the commonest first, with those that are struck together', () => {
    const strokes = [
      stroke(0, ['kick', 'hat']),
      stroke(0.5, ['hat']),
      stroke(1, ['snare', 'hat']),
      stroke(1.5, ['snare']),
      stroke(2, ['hat']),
    ]
    expect(drumsCounted(playing({ strokes }))).toEqual([
      { drum: 'hat', times: 4 },
      { drum: 'snare', times: 2 },
      { drum: 'kick', times: 1 },
    ])
    expect(drumsCounted(playing({}))).toEqual([])
  })

  it('are none where a bow bites into the string, and those that are struck beside the notes are', () => {
    const notes = [note(0, 9.6), note(10, 34), note(35, 42), note(43, 49)]
    const bites = notes.map(({ atSec }) => stroke(atSec + 0.02, ['kick', 'cymbal']))
    // It scratches now and then as well, while the note is held.
    const scratches = [1.9, 3.3, 7.4, 9.1].map((atSec) => stroke(atSec, ['hat']))
    const bowed = playing({ kind: 'line', notes, strokes: [...bites, ...scratches] })
    expect(drumsCounted(bowed)).toEqual([])
    // Short strokes of the bow bite as often as somebody plays a drum.
    const short = Array.from({ length: 16 }, (_, i) => note(1.5 * i, 1.5 * i + 1.4))
    const biting = short.map(({ atSec }) => stroke(atSec + 0.02, ['kick']))
    expect(drumsCounted(playing({ kind: 'line', notes: short, strokes: biting }))).toEqual([])
    const hats = Array.from({ length: 49 }, (_, i) => stroke(i + 0.5, ['hat']))
    const band = playing({ kind: 'line', notes, strokes: [...bites, ...hats] })
    expect(drumsCounted(band)).toEqual([
      { drum: 'hat', times: 49 },
      { drum: 'kick', times: 4 },
      { drum: 'cymbal', times: 4 },
    ])
  })
})

describe('the stroke of a drum that a kit is made of', () => {
  it('is one with no other drum in it, the surest, and of those the one that rings the longest', () => {
    const strokes = [
      stroke(0, ['kick', 'hat'], { sure: 1 }),
      stroke(1, ['kick'], { sure: 0.7, rings: 0.3 }),
      stroke(2, ['kick'], { sure: 0.9, rings: 0.1 }),
      stroke(3, ['kick'], { sure: 0.9, rings: 0.25 }),
      stroke(4, ['hat'], { rings: 0.03 }),
    ]
    // Each begins a few thousandths of a second before it is struck, and the hat is over at once.
    expect(drumsAlone(playing({ strokes }))).toEqual([{ drum: 'kick', fromSec: 2.99, toSec: 3.25 }])
  })

  it('is one with no note under it, and is told where every one of them has', () => {
    const strokes = [
      stroke(0, ['kick'], { sure: 1 }),
      stroke(1, ['kick'], { sure: 0.6 }),
      stroke(2, ['snare']),
    ]
    const notes = [note(0.1, 0.9), note(1.8, 2.1)]
    const alone = drumsAlone(playing({ kind: 'line', strokes, notes }))
    expect(alone).toEqual([
      { drum: 'kick', fromSec: 0.99, toSec: 1.2 },
      { drum: 'snare', fromSec: 1.99, toSec: 2.2, overNote: true },
    ])
    const chords = [{ atSec: 0, endSec: 3, symbol: 'Am', sure: 0.8 }]
    const under = drumsAlone(playing({ kind: 'chords', strokes, chords }))
    expect(under.map(({ overNote }) => overNote)).toEqual([true, true])
  })
})
