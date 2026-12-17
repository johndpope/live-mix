// Which drums of a piece are a machine, and in which of its bars. The drums are
// written here as rows, so a reader sees which of them go round and which a
// hand plays another way each time.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { type PartSound } from '../piece/format'
import { perform } from '../piece/perform'
import { machineIn } from '../report/machine'
import { FREE, inOrder, MACHINE, noted, RESTS } from './groove-support'
import { bowed, pieceOf, recording, STRICT } from './piece-support'

/** Two strokes in a bar. */
const HEART = 'x.......x.......'

/** Four bars that somebody recorded, and the same where nobody knows how many beats those are. */
const HITS = { tempo: 120, seconds: 8, hits: true }
const RECORDED = [
  recording('beat', { seconds: 8, loop: { ...HITS, beats: 16 } }, { role: 'drums' }),
  recording('unknown', { seconds: 8, loop: HITS }, { role: 'drums' }),
]
/** Six bars of them, each cut in another way. */
const CUTS = ['0-4', '4-8', '2-4 0-2', '6-8 4-6', '1-4 0-1', '5-8 4-5']

/** A kit of somebody's own, with a hat that is called after what it is made of. */
const OWN: PartSound = {
  ...bowed(),
  id: 'my-kit',
  role: 'drums',
  drums: { kick: 60, clap: 61, 'noise hat': 62 },
}

/** Sixteen bars of drums, and what a piece has beside them or in their place. */
const played = (
  drums: JsonValue,
  { parts, play, section }: Partial<Record<'parts' | 'play' | 'section', JsonObject>> = {},
): JsonObject => ({
  parts: { drums: 'club-kit', ...parts },
  sections: { A: { bars: 16, play: { drums, ...play }, ...section } },
})

/** Sixteen bars of a kit, struck in these rows. */
const struck = (steps: JsonObject): JsonObject => played({ steps })

/** So many bars of the recording. */
const recorded = (drums: JsonObject, section: JsonObject = {}, sound = 'beat'): JsonObject =>
  played(drums, { parts: { drums: sound }, section })

/** Sixteen bars of a row: as it is in the first and the ninth, and with another stroke added in each of the others. */
const withOneMore = (row: string): string => {
  const free = [...row].flatMap((sign, step) => (sign === '.' ? [step] : []))
  return Array.from({ length: 16 }, (_, bar) => {
    const step = free[(bar * 5) % free.length]
    return bar % 8 === 0 ? row : `${row.slice(0, step)}x${row.slice(step + 1)}`
  }).join(' ')
}

/** A drum that is struck somewhere else in each of so many bars, and in no more of them. */
const freeIn = (bars: number): string =>
  [...FREE.slice(0, bars), ...FREE.slice(bars).map(() => RESTS)].join(' ')

/** Sixteen bars of the recording, so many of them different, one after the other and again from the first. */
const cutInto = (different: number): string =>
  FREE.map((_, bar) => CUTS[bar % different]).join(' | ')

/** The bars in which the drums of a document go round, by their numbers. */
async function barsIn(document: JsonObject): Promise<number[]> {
  const piece = await pieceOf({ feel: STRICT, ...document }, ...RECORDED, OWN)
  const timeline = timelineOf(piece)
  return [...machineIn(perform(piece, timeline), timeline)].sort((a, b) => a - b)
}

const ALL = Array.from({ length: 16 }, (_, bar) => bar + 1)

describe('drums', () => {
  it.each<[what: string, document: JsonObject]>([
    ['play every bar as the one before it', struck(MACHINE)],
    [
      'come in one after the other and fill the last bar of eight',
      struck({
        kick: `${`${MACHINE.kick} `.repeat(7)}x...x...x..x..xx`,
        clap: `${`${RESTS} `.repeat(4)}${`${MACHINE.clap} `.repeat(3)}....x.......xxxx`,
        'closed hat': `${`${RESTS} `.repeat(8)}${`${MACHINE['closed hat']} `.repeat(8)}`.trim(),
      }),
    ],
    [
      'have a hand at the hats, a cymbal, the shaker and a drum of its own, never twice the same way',
      played(
        {
          steps: {
            ...{ ...MACHINE, 'closed hat': inOrder(5, 3) },
            ...{ crash: inOrder(9, 1), shaker: inOrder(7, 6) },
          },
        },
        {
          parts: { hand: 'night-drum' },
          play: { hand: noted(inOrder(3, 2), ['C3']) },
        },
      ),
    ],
    [
      'have a hat of noise that a hand plays, in a kit of somebody',
      played(
        { steps: { kick: MACHINE.kick, clap: MACHINE.clap, 'noise hat': inOrder(5, 3) } },
        { parts: { drums: 'my-kit' } },
      ),
    ],
    [
      'have names that nobody knows',
      played(
        { steps: { double: MACHINE.kick, pip: MACHINE.clap } },
        { parts: { drums: 'glitch-kit' } },
      ),
    ],
    [
      'have one kick and one clap in a bar',
      struck({ kick: 'x...............', clap: '........x.......' }),
    ],
    [
      'are one drum on both beats of 6/8',
      played({ steps: { kick: 'x.....x.....' } }, { section: { meter: '6/8' } }),
    ],
    ['are a recording that is held', recorded({ hold: true })],
  ])('are a machine where they %s', async (_, document) => {
    expect(await barsIn(document)).toEqual(ALL)
  })

  it.each<[what: string, document: JsonObject]>([
    [
      'are played by a hand, each bar in another way',
      struck({ kick: inOrder(5, 3), clap: inOrder(7, 6), 'closed hat': 'x.x.x.x.x.x.x.x.' }),
    ],
    [
      'are one beat, with another stroke added every time',
      struck({
        kick: withOneMore('x.......x.......'),
        clap: withOneMore('....x.......x...'),
        'closed hat': 'x.x.x.x.x.x.x.x.',
      }),
    ],
    [
      'are a shaker and hats, and no beat',
      struck({ 'closed hat': MACHINE['closed hat'], shaker: 'x.xx' }),
    ],
    ['are a heart, with a shaker beside it', struck({ kick: HEART, shaker: 'x.xx' })],
    ['are a recording of nobody knows how many beats', recorded({ hold: true }, {}, 'unknown')],
  ])('are none where they %s', async (_, document) => {
    expect(await barsIn(document)).toEqual([])
  })

  it.each<[what: string, document: JsonObject, other: JsonObject]>([
    [
      'have a kick and a clap beside which another one is struck freely in three bars, and not in four',
      struck({ ...MACHINE, rim: freeIn(3) }),
      struck({ ...MACHINE, rim: freeIn(4) }),
    ],
    [
      'are one drum that is struck more than twice in a bar, and not twice',
      struck({ kick: `${`${HEART} `.repeat(15)}x.......x...x...` }),
      struck({ kick: HEART }),
    ],
    [
      'are a recording of four bars that comes three times, and not one that is over before',
      recorded({ hold: true }, { bars: 12 }),
      recorded({ hold: true }, { bars: 11 }),
    ],
    [
      'are as many beats of it in shorter bars, and not fewer',
      recorded({ hold: true }, { bars: 16, meter: '3/4' }),
      recorded({ hold: true }, { bars: 15, meter: '3/4' }),
    ],
    [
      'are pieces of it of which five bars come again, and not six in as many',
      recorded({ cut: cutInto(5) }),
      recorded({ cut: cutInto(6) }),
    ],
  ])('are a machine where they %s', async (_, document, other) => {
    expect((await barsIn(document)).length).toBeGreaterThan(0)
    expect(await barsIn(other)).toEqual([])
  })

  it('are one in the bars in which they play', async () => {
    const rows = FREE.map((_, bar) => (bar >= 4 && bar < 12 ? MACHINE.kick : RESTS)).join(' ')
    expect(await barsIn(struck({ kick: rows, 'closed hat': 'x.' }))).toEqual(ALL.slice(4, 12))
  })
})
