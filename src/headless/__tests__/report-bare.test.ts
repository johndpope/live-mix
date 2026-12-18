// Whether anybody joins a groove. Every piece here has drums that go round and
// one figure in its keys. Who else plays is named in each test: nobody, one who
// holds a chord, one who moves in small steps, one who answers.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { perform } from '../piece/perform'
import { type Remark } from '../report'
import { bareIn } from '../report/bare'
import { FREE, MACHINE } from './groove-support'
import { bowed, pieceOf, recording, STRICT } from './piece-support'

/** Two bars that go round over a beat, and rest between their strokes. */
const FIGURE = 'x..x..x......... ..x...x...x.....'

const following = (rhythm: string): JsonObject => ({ follow: 'chords', rhythm })

/** Somebody who plays: on what, and what. */
type Who = readonly [part: JsonValue, play: JsonValue]
type Band = Readonly<Record<string, Who>>

const kit = (role: string, steps: JsonObject): Who => [{ sound: 'club-kit', role }, { steps }]

const KEYS: Who = ['tine-piano', following(FIGURE)]
const BASS: Who = [{ sound: 'sub-bass', role: 'bass' }, 'A1:1.5 A1:2.5 | F1:1.5 F1:2.5']
/** One chord a bar, held until the next. */
const PAD: Who = [{ sound: 'my-bow', role: 'pad' }, { follow: 'chords' }]
const SHAKER: Who = kit('percussion', { shaker: 'xxxxxxxxxxxxxxxx' })
/** Two notes where the figure rests. */
const ANSWER: Who = [{ sound: 'tine-piano', role: 'lead' }, 'r:2.5 A5:.5 G5:1 | r:3.5 E5:.5']
const HAND: Who = kit('percussion', { 'high conga': '...x......x..x..' })

/** What a bar of a recording is, for a loop that somebody played. */
const loop = (id: string, role: 'percussion' | 'drums' | 'voice'): ReturnType<typeof recording> =>
  recording(
    id,
    { seconds: 2, loop: { tempo: 120, beats: 4, seconds: 2, hits: role !== 'voice' } },
    { role },
  )

/** Sixteen bars of keys over a machine and a bass, with whoever else is there. */
const groove = (
  others: Band = {},
  section: JsonObject = {},
  piece: JsonObject = {},
): JsonObject => {
  const band: Band = {
    ...{ drums: ['club-kit', { steps: MACHINE }], bass: BASS, keys: KEYS },
    ...others,
  }
  const each = (at: 0 | 1): JsonObject =>
    Object.fromEntries(Object.entries(band).map(([name, who]) => [name, who[at]]))
  return {
    ...{ tempo: 120, parts: each(0) },
    sections: { A: { bars: 16, chords: 'Am7 | Fmaj7', play: each(1), ...section } },
    ...piece,
  }
}

/** The same, of which the last bars have a pad and a shaker as well. */
const filledFor = (bars: number): JsonObject => {
  const whole = groove({ pad: PAD, shaker: SHAKER }) as { sections: { A: JsonObject } }
  const { A } = whole.sections
  return {
    ...whole,
    sections: {
      A: { ...A, bars: 16 - bars, play: { ...(A.play as JsonObject), pad: 'off', shaker: 'off' } },
      B: { ...A, bars },
    },
    form: 'A B',
  }
}

/** What is said of a piece. */
async function saidOf(document: JsonObject): Promise<Remark[]> {
  const sounds = [loop('hand', 'percussion'), loop('break', 'drums'), loop('hum', 'voice')]
  const piece = await pieceOf({ feel: STRICT, ...document }, bowed('whole'), ...sounds)
  const timeline = timelineOf(piece)
  return bareIn(perform(piece, timeline), timeline).map(({ its }) => its)
}

const TOLD: readonly [what: string, document: JsonObject, parts?: readonly string[]][] = [
  ['nobody else', groove()],
  ['no bass either', groove({ bass: ['sub-bass', 'off'] })],
  ['one who holds, and nobody who moves', groove({ pad: PAD })],
  ['one who moves, and nobody who holds', groove({ shaker: SHAKER })],
  ['one who holds and one who answers', groove({ pad: PAD, answer: ANSWER })],
  [
    'hats and a shaker that move, who are as good as one, and one who answers',
    groove({
      drums: ['club-kit', { steps: { ...MACHINE, 'closed hat': 'xxxxxxxxxxxxxxxx' } }],
      ...{ shaker: SHAKER, answer: ANSWER },
    }),
  ],
  [
    'others who strike with the keys and make them thicker',
    groove({
      felt: ['felt-piano', following(FIGURE)],
      ...{ low: ['tine-piano', following(FIGURE)], high: ['tine-piano', following(FIGURE)] },
    }),
    ['keys', 'felt', 'low', 'high'],
  ],
  [
    'what lies behind it all, however much of it',
    groove({
      rain: [{ sound: 'my-bow', role: 'texture' }, { follow: 'chords' }],
      ticks: kit('effect', { shaker: 'xxxxxxxxxxxxxxxx' }),
    }),
  ],
  ['a break that somebody played, which is its beat', groove({ break: ['break', { hold: true }] })],
  ['a hand that performs it', groove({}, {}, { performing: true })],
  ['a swing', groove({}, {}, { feel: { ...STRICT, swing: 0.62 } })],
  ['chords that never settle', groove({ keys: ['tine-piano', following(FREE.join(' '))] })],
]

const NOT_TOLD: readonly [what: string, document: JsonObject][] = [
  ['somebody holds and somebody moves', groove({ pad: PAD, shaker: SHAKER })],
  [
    'somebody holds and the hats of the machine move',
    groove({
      drums: ['club-kit', { steps: { ...MACHINE, 'closed hat': 'xxxxxxxxxxxxxxxx' } }],
      pad: PAD,
    }),
  ],
  [
    'somebody holds and a loop of hand drums plays',
    groove({ pad: PAD, hand: ['hand', { hold: true }] }),
  ],
  ['somebody sings and somebody moves', groove({ hum: ['hum', { hold: true }], shaker: SHAKER })],
  [
    'the bass moves and somebody holds',
    groove({ bass: [BASS[0], '(A1:.25)*16 | (F1:.25)*16'], pad: PAD }),
  ],
  ['three join, none of whom holds', groove({ shaker: SHAKER, answer: ANSWER, hand: HAND })],
  [
    'the chords move by themselves',
    groove({ keys: ['tine-piano', following('xx.xx.xx.xx.xx.x')] }),
  ],
  [
    'the drums never go round',
    groove({ drums: ['club-kit', { steps: { kick: FREE.join(' ') } }] }),
  ],
  ['there are no drums', groove({ drums: ['club-kit', 'off'] })],
  ['nobody strikes a chord', groove({ keys: ['tine-piano', 'off'] })],
  [
    'it is a dance in three, with a chord on the second beat and on the third',
    groove(
      {
        drums: ['club-kit', { steps: { kick: 'x...........', clap: '....x...x...' } }],
        ...{ bass: [BASS[0], 'A1:3 | F1:3'], keys: ['tine-piano', following('....x...x...')] },
      },
      {},
      { meter: '3/4' },
    ),
  ],
  [
    'the chords are a pulse, as in a march',
    groove({ keys: ['tine-piano', following('....x.......x...')] }),
  ],
]

/** What is told, and the same with a little more. */
const LIMITS: readonly [what: string, told: JsonObject, other: JsonObject][] = [
  ['sixteen bars, and not of fifteen', groove(), groove({}, { bars: 15 })],
  [
    'four chords in two bars, and not of three',
    groove({ keys: ['tine-piano', following('x..x............ ..x.......x.....')] }),
    groove({ keys: ['tine-piano', following('x..x............ ..x.............')] }),
  ],
  ['more than half of its bars, and not of half of them', filledFor(7), filledFor(8)],
  [
    'two others, and not of three',
    groove({ answer: ANSWER, hand: HAND }),
    groove({ answer: ANSWER, hand: HAND, pad: PAD }),
  ],
  [
    'one who strikes in half of the steps, and not of one who strikes in more',
    groove({ pad: PAD, shaker: kit('percussion', { shaker: 'x.x.x.x.x.x.x.x.' }) }),
    groove({ pad: PAD, shaker: kit('percussion', { shaker: 'x.x.x.x.x.x.x.xx' }) }),
  ],
  [
    'notes of less than two beats, and not of two',
    groove({ pad: [PAD[0], '[A3 C4]:1.9 r:2.1 | [A3 C4]:1.9 r:2.1'], shaker: SHAKER }),
    groove({ pad: [PAD[0], '[A3 C4]:2 r:2 | [A3 C4]:2 r:2'], shaker: SHAKER }),
  ],
]

describe('a groove', () => {
  it.each(TOLD)('is bare with %s', async (_, document, parts = ['keys']) => {
    expect(await saidOf(document)).toEqual([
      expect.objectContaining({ code: 'bare', parts }) as Remark,
    ])
  })

  it.each(NOT_TOLD)('is not told of where %s', async (_, document) => {
    expect(await saidOf(document)).toEqual([])
  })

  it.each(LIMITS)('is told of %s', async (_, document, other) => {
    expect((await saidOf(document)).map(({ code }) => code)).toEqual(['bare'])
    expect(await saidOf(other)).toEqual([])
  })

  it('is told of by how long a note is written, whoever plays it', async () => {
    // A hand lets go of a chord a good while before a rest.
    const pad = (notes: string): Band => ({
      pad: [{ ...(PAD[0] as JsonObject), performing: true }, notes],
    })
    const half = groove({ ...pad('[A3 C4]:2 r:2 | [A3 C4]:2 r:2'), shaker: SHAKER })
    expect(await saidOf(half)).toEqual([])
    // One that is held into the next bar joins that one too. The last two bars have the keys alone.
    const into = groove(
      { ...pad('r:3 [A3 C4]:1~ | [A3 C4]:1.2 r:2.8'), answer: ANSWER, hand: HAND },
      { bars: 14 },
      { form: 'A B' },
    ) as { sections: { A: JsonObject } }
    const { A } = into.sections
    const alone = { ...(A.play as JsonObject), pad: 'off', answer: 'off', hand: 'off' }
    const B = { ...A, bars: 2, play: alone }
    expect(await saidOf({ ...into, sections: { A, B } })).toEqual([])
  })

  it('is told in how many of its bars, and who would fill them', async () => {
    const count =
      'over drums that go round, no more than two others join the chords of "keys", the bass and the beat in 9 of 16 bars, and little lies between their strokes'
    const cure =
      'unless it is meant to be bare, a chord that is held, a shaker in sixteenths and a voice that answers where they rest fill it, and "duck" keeps what is added under the chords'
    expect(await saidOf(filledFor(7))).toEqual([
      { code: 'bare', said: `${count}: ${cure}`, parts: ['keys'] },
    ])
  })

  it('is told of nobody who is there already', async () => {
    const said = async (others: Band): Promise<string> => {
      const [bare] = await saidOf(groove(others))
      return bare.said
    }
    const fill = 'they rest fill it'
    expect(await said({ pad: PAD })).toContain(
      `bare, a shaker in sixteenths and a voice that answers where ${fill}`,
    )
    expect(await said({ shaker: SHAKER })).toContain(
      `bare, a chord that is held and a voice that answers where ${fill}`,
    )
    expect(await said({ bass: ['sub-bass', 'off'] })).toContain(
      'join the chords of "keys" and the beat in 16 of 16 bars',
    )
  })
})
