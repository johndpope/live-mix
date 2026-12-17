// What is said of how a part is struck where it goes round with the drums. A
// figure is to come the same each time and a hand rolls its chords, so nobody is
// told to have a hand play it. Whatever else the part can do is still said, and
// the parts beside it can have a hand all the same.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { outlinePiece, type Remark } from '../report'
import { FREE, MACHINE } from './groove-support'
import { pieceOf, STRICT } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const AT_ONCE = 'begin in one instant, as no hand strikes them: '
const EVENLY = 'about as hard: '
const HAND = '"performing": true has a hand play '
const STRENGTH = '"@" behind a note, or X, x and o in a "rhythm", say how hard it is struck'

/** Two bars that go round, and a tune in quarter notes with nothing written of how hard it is struck. */
const FIGURE = 'x..x..x......... ..x...x...x.....'
const TUNE = Array<string>(4).fill('E5:1 D5 C5 D5 | A4:1 C5 D5 E5').join(' | ')

/** Eight bars of keys that play the figure to the letter, over a machine where nothing else is said. */
const groove = (
  play: JsonObject = {},
  parts: JsonObject = {},
  more: JsonObject = {},
): JsonObject => ({
  ...{ feel: STRICT, parts: { drums: 'club-kit', keys: 'tine-piano', ...parts } },
  sections: {
    A: {
      ...{ bars: 8, chords: 'Am7 | Fmaj7 | Cmaj7 | G6' },
      play: { drums: { steps: MACHINE }, keys: { follow: 'chords', rhythm: FIGURE }, ...play },
    },
    ...more,
  },
})

/** What is said of how its parts are struck, by its code: before it is made, or else of what was. */
const struckIn = (remarks: readonly Remark[]): Readonly<Record<string, string>> =>
  Object.fromEntries(
    remarks.flatMap(({ code, said }) =>
      code === 'struck_at_once' || code === 'one_touch' ? [[code, said]] : [],
    ),
  )
const saidOf = async (document: JsonObject): Promise<Readonly<Record<string, string>>> =>
  struckIn(outlinePiece(await pieceOf(document)).remarks)

describe('a figure that goes round with the drums', () => {
  it('is told how hard and how far apart it is struck, and of no hand', async () => {
    const said = await saidOf(groove())
    expect(said.struck_at_once).toMatch(new RegExp(`^the notes .* "keys" .* ${AT_ONCE}"roll" in`))
    expect(said.one_touch).toMatch(new RegExp(`^"keys" .* ${EVENLY}${STRENGTH}`))
  })

  it('is told the same once it is made', async () => {
    const { report } = await new Reporter().of(groove())
    expect(struckIn(report.remarks)).toEqual(await saidOf(groove()))
  }, 60_000)

  it('is even no more once some of its strokes are an accent and some are soft', async () => {
    const rhythm = 'x..o..X......... ..x...o...X.....'
    const { one_touch } = await saidOf(groove({ keys: { follow: 'chords', rhythm } }))
    expect(one_touch).toBeUndefined()
  })

  it.each<[what: string, document: JsonObject]>([
    ['no drums at all', groove({ drums: 'off' })],
    [
      'drums that never go round',
      groove({ drums: { steps: { kick: FREE.slice(0, 8).join(' ') } } }),
    ],
    [
      'drums that go round in fewer than half of its bars',
      groove({}, {}, { B: { like: 'A', bars: 10, play: { drums: 'off' } } }),
    ],
  ])('can have a hand over %s', async (_, document) => {
    const said = await saidOf(document)
    expect(said.struck_at_once).toContain(`${AT_ONCE}${HAND}it, and "roll" in`)
    expect(said.one_touch).toContain(`${EVENLY}${HAND}it, ${STRENGTH}`)
  })

  it('has none where a tune beside it can have one, and that one is named', async () => {
    const parts = { lead: { sound: 'felt-piano', role: 'lead' } }
    const { one_touch: both } = await saidOf(groove({ lead: TUNE }, parts))
    expect(both).toMatch(/^"keys" \(.*\) and "lead" \(.*\) each strike all of their notes/)
    expect(both).toContain(`${EVENLY}${HAND}"lead", ${STRENGTH}`)
    // Without the drums both can.
    const { one_touch: free } = await saidOf(groove({ lead: TUNE, drums: 'off' }, parts))
    expect(free).toContain(`${EVENLY}${HAND}them, ${STRENGTH}`)
  })

  it('leaves a part out that has a hand already, and names the one that has none', async () => {
    const byHand: JsonValue = { contour: 0, voice: 0, depth: 0 }
    const parts = { lead: { sound: 'felt-piano', role: 'lead', performing: byHand } }
    const { one_touch: said } = await saidOf(groove({ lead: TUNE, drums: 'off' }, parts))
    expect(said).toMatch(/^"keys" \(.*\) and "lead" \(.*\) each strike all of their notes/)
    expect(said).toContain(`${EVENLY}${HAND}"keys", ${STRENGTH}`)
  })
})
