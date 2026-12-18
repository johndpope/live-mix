// What a piece is told whose notes are held for longer than what plays them
// lasts. A bow, a breath or a voice was recorded for so many seconds, and a note
// of it is over then, unless its recording goes round.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type LibraryInstrument, type SoundFamily } from '../../library/types'
import { type Issue } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { shelfSound } from '../piece/shelf'
import { STRICT } from './piece-support'
import { bowed, inLibrary, levelAt, played, type Recorded, soundOf } from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A key at C4 of 3 seconds, which speaks after 0.2 of them, and one at C5 of 6. */
const KEYS: readonly Recorded[] = [
  { note: 60, audio: bowed(60), zone: { lowNote: 54, highNote: 66 } },
  { note: 72, audio: bowed(72, { seconds: 6 }), zone: { lowNote: 67, highNote: 78 } },
]
const soundAs = (family?: SoundFamily, over: Recorded['zone'] = {}): Promise<PartSound> =>
  soundOf(
    KEYS.map((one) => ({ ...one, zone: { ...one.zone, ...over } })),
    family,
  )

/** What is said of a part that plays this, one second a beat. */
async function toldOf(
  sound: PartSound,
  play: string | JsonObject,
  params: JsonObject = {},
): Promise<string[]> {
  const bars = typeof play === 'string' ? play.split('|').length : 2
  const { issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: 60 },
      parts: { it: { sound: sound.id, feel: STRICT, params } },
      sections: { A: { bars, play: { it: play } } },
    },
    { finder: { find: () => Promise.resolve({ sound }) } },
  )
  expect(issues.filter(({ kind }: Issue) => kind === 'wrong')).toEqual([])
  return issues.flatMap(({ path, message }) =>
    message.includes('for longer than') ? [`${path}: ${message}`] : [],
  )
}
const MENDS =
  'A shorter note mends that, or a longer recording, and for an instrument that was made here a change with "loop":true, where the recording was held long enough'

describe('a note that is held for longer than its recording lasts', () => {
  it('is told with its second and with what is missing', async () => {
    const sound = await soundAs()
    // 3 seconds of which the first 0.2 are before its time.
    const long = 'r:2 C4:2~ | C4:2 r:2'
    expect(await toldOf(sound, long)).toEqual([
      `parts.it: holds a note for longer than its recording lasts: C4 at 2 s is over 1.2 s too soon. ${MENDS}`,
    ])
    const { left } = await played(sound, long, { tempo: 60 })
    expect(levelAt(left, 2 + 2.6, 0.15)).toBeGreaterThan(-40)
    expect(levelAt(left, 2 + 2.9, 1)).toBeLessThan(-80)
  })

  it('is sooner over where it is higher than it was recorded', async () => {
    // Half an octave higher it goes by 1.41 times as fast: 2.12 s, of which 0.14 are before its time.
    expect(await toldOf(await soundAs(), 'F#4:4 | r:4')).toEqual([
      `parts.it: holds a note for longer than its recording lasts: F#4 at 0 s is over 2 s too soon. ${MENDS}`,
    ])
  })

  it('is sooner over in a part that is tuned up, where all of it goes by faster', async () => {
    // An octave higher the 3 seconds are 1.5, of which 0.1 are before its time.
    expect(await toldOf(await soundAs(), 'C4:4 | r:4', { tune: 11, fine: 100 })).toEqual([
      `parts.it: holds a note for longer than its recording lasts: C4 at 0 s is over 2.6 s too soon. ${MENDS}`,
    ])
  })

  it('is told with the others of its part, the one that lacks the most first', async () => {
    const [told, ...more] = await toldOf(
      await soundAs(),
      'C4:4 | C5:4~ | C5:2.8 r:1.2 | D4:4 | r:4 | C4:3.5 r:0.5 | C4:3.2 r:0.8 | r:4',
    )
    expect(more).toEqual([])
    expect(told).toMatch(
      /^parts\.it: holds 5 notes for longer than their recordings last: D4 at 12 s is over 1\.5 s too soon, C4 at 0 s 1\.2 s, C5 at 4 s 1 s and 2 more\. /,
    )
  })

  it('is told as well where a section holds it', async () => {
    expect(await toldOf(await soundAs(), { hold: 'C4' })).toEqual([
      `parts.it: holds a note for longer than its recording lasts: C4 at 0 s is over 5.2 s too soon. ${MENDS}`,
    ])
  })
})

/** An instrument of these keys whose name says nothing of what it is, which was made here or came with its own file. */
async function unnamed(keys: readonly Recorded[], own?: LibraryInstrument['own']) {
  const { shelf, instrument } = inLibrary(keys)
  const family = { value: 'strings', from: 'sound', sure: 0.6 } as const
  const get = (id: string) =>
    id === instrument.id ? { ...instrument, family, own } : shelf.get(id)
  const found = await shelfSound({ ...shelf, get }, instrument.id)
  if (!found || 'wrong' in found) throw new Error('there is no such instrument')
  return found.sound
}

describe('an instrument that was made here and whose name says nothing', () => {
  it('is told of where its recordings are as loud all along', async () => {
    expect(await toldOf(await unnamed(KEYS, {}), 'C4:4 | r:4')).toEqual([
      `parts.it: holds a note for longer than its recording lasts: C4 at 0 s is over 1.2 s too soon. ${MENDS}`,
    ])
  })

  it('is not where they get softer from the first moment on, as what is struck does', async () => {
    const struck = KEYS.map(({ audio: { channels, sampleRate }, ...one }) => {
      const dying = channels.map((channel) =>
        channel.map((value, i) => value * 0.1 ** (i / sampleRate / 1.5)),
      )
      return { ...one, audio: { channels: dying, sampleRate } }
    })
    expect(await toldOf(await unnamed(struck, {}), 'C4:4 | r:4')).toEqual([])
  })
})

describe('nothing is told', () => {
  it('of a note that is over in time, or hardly before it', async () => {
    const sound = await soundAs()
    expect(await toldOf(sound, 'C4:2.5 r:1.5 | C4:2.9 r:1.1')).toEqual([])
  })

  it('of one that goes round', async () => {
    const loop = { startFrame: 48_000, endFrame: 120_000 }
    expect(await toldOf(await soundAs('strings', { loop }), 'C4:4~ | C4:4')).toEqual([])
  })

  it('of what is struck, which nobody holds', async () => {
    for (const family of ['piano', 'mallet'] as const)
      expect(await toldOf(await soundAs(family), 'C4:4~ | C4:4'), family).toEqual([])
  })

  it('of what only its sound was taken for something that is held', async () => {
    expect(await toldOf(await unnamed(KEYS), 'C4:4~ | C4:4')).toEqual([])
  })
})
