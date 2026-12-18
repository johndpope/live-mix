// What falls silent in a piece, or lies too loud in it, though everything in
// it can be read: a motif that is over long before its section is, rows of a
// kit that a section like another no longer has, a single drum with the place
// of a whole kit. None of it is wrong. It is said, so that it can be meant.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'

/** All that is said of a piece in 4/4 whose sections are these. */
async function told(
  sections: JsonObject,
  { parts = { bass: 'sub-bass', kit: 'club-kit' }, ...more }: JsonObject = {},
): Promise<string[]> {
  const piece = { title: 'Back stairs', tempo: 122, key: 'G minor', parts, ...more }
  const form = Object.keys(sections)
  const { issues } = await checkPiece({ ...piece, sections, form })
  return issues.filter(({ usual }) => !usual).map(issueLine)
}

const FOUR = 'X...X...X...X...'
const HATS = '..x...x...x...x.'

describe('a motif that is all a part plays', () => {
  const motifs = { walk: 'G1:1 Bb1:1 D2:2 | C2:4', stab: 'G3:1 r:1' }
  const bass = async (play: JsonValue, bars: number): Promise<string[]> =>
    (
      await told({ A: { bars, play: { bass: play, kit: { steps: { kick: FOUR } } } } }, { motifs })
    ).filter((line) => line.startsWith('sections.A.play.bass'))

  it('is played once, and the bars it leaves empty are named with what fills them', async () => {
    expect(await bass('walk', 8)).toEqual([
      'sections.A.play.bass: "walk" has 2 bars and is played once, so bars 3 to 8 are empty. {"motif": "walk", "at": [0, 8, 16, 24]} plays it to the end',
    ])
    expect(await bass({ motif: 'walk', up: 2 }, 3)).toEqual([
      'sections.A.play.bass: "walk" has 2 bars and is played once, so bar 3 is empty. "at": [0, 8] plays it to the end',
    ])
    // Half a bar of it leaves the other half to whoever listens, and three bars after that.
    expect(await bass('stab', 4)).toEqual([
      'sections.A.play.bass: "stab" has 2 beats and is played once, so bars 2 to 4 are empty. {"motif": "stab", "at": [0, 4, 8, 12]} plays it to the end',
    ])
    expect(await bass({ motif: 'stab', stretch: 4 }, 32)).toEqual([
      'sections.A.play.bass: "stab" has 2 bars and is played once, so bars 3 to 32 are empty. "at": [0, 8, 16, …, 120] plays it to the end',
    ])
  })

  it('is as it was meant where it says when, where it fills its section, and beside another', async () => {
    expect(await bass({ motif: 'walk', at: 0 }, 8)).toEqual([])
    expect(await bass({ motif: 'walk', stretch: 2 }, 4)).toEqual([])
    expect(await bass('walk', 2)).toEqual([])
    expect(await bass('stab', 1)).toEqual([])
    expect(await bass(['walk', { motif: 'walk', at: 16 }], 8)).toEqual([])
  })
})

describe('a kit in a section like another', () => {
  const kit = (steps: JsonObject): JsonObject => ({ play: { kit: { steps } } })
  const A = { bars: 2, ...kit({ kick: FOUR, 'closed hat': HATS, clap: '....x...', ride: '....' }) }
  const ofB = async (play: JsonObject): Promise<string[]> =>
    (await told({ A, B: { like: 'A', ...play } })).filter((line) => line.includes('sections.B'))

  it('has the rows that are written there and no others, and those that fall silent are named', async () => {
    expect(await ofB(kit({ crash: 'x...............' }))).toEqual([
      'sections.B.play.kit: takes the place of all that "kit" does in A, so kick, closed hat and clap are silent here',
    ])
    // A drum by another word for it is the same drum.
    expect(await ofB(kit({ hats: 'xxxxxxxxxxxxxxxx', kick: FOUR }))).toEqual([
      'sections.B.play.kit: takes the place of all that "kit" does in A, so clap is silent here',
    ])
    // One that the kit has not never sounded.
    const gong = { bars: 1, ...kit({ gong: 'x...' }) }
    expect(await told({ A: gong, B: { like: 'A', ...kit({ kick: 'x...' }) } })).toEqual([
      expect.stringMatching(/^sections\.A\.play\.kit\.steps\.gong: /),
    ])
  })

  it('is as it was meant where every row is there, at rest too, and where it plays nothing', async () => {
    expect(await ofB(kit({ kick: FOUR, 'closed hat': '....', clap: '....' }))).toEqual([])
    expect(await ofB({ play: { kit: 'off' } })).toEqual([])
    expect(await ofB({})).toEqual([])
  })
})

describe('a part that is called as one drum of a kit is', () => {
  const role = async (parts: JsonObject): Promise<string[]> => {
    const play = Object.fromEntries(
      Object.keys(parts).map((name) => [name, { steps: { hat: HATS } }]),
    )
    return (await told({ A: { bars: 1, play } }, { parts })).filter((line) =>
      line.startsWith('parts.'),
    )
  }

  it('is told that it is as loud as a whole kit, and what makes it a hat', async () => {
    expect(await role({ 'closed hat': 'club-kit', crash: { sound: 'club-kit' } })).toEqual([
      'parts.closed hat: is as loud as a whole kit, as its name says no role. "role": "hats" puts it 10 dB under the kick',
      'parts.crash: is as loud as a whole kit, as its name says no role. "role": "hats" puts it 10 dB under the kick',
    ])
    expect(await role({ cowbell: 'club-kit' })).toEqual([
      'parts.cowbell: is as loud as a whole kit, as its name says no role. "role": "percussion" puts it 8 dB under the kick',
    ])
    expect(await role({ rim: 'club-kit' })).toEqual([
      'parts.rim: is as loud as a whole kit, as its name says no role. "role": "snare" puts it 2 dB under the kick',
    ])
  })

  it('has nothing to be told where its name or itself says what it is, or it is a whole kit', async () => {
    expect(await role({ hats: 'club-kit', clap: 'club-kit', kick: 'club-kit' })).toEqual([])
    expect(await role({ 'open hat': { sound: 'club-kit', role: 'drums' } })).toEqual([])
    // How loud it is was thought of here, and it is no more as loud as a kit.
    expect(await role({ crash: { sound: 'club-kit', level: -8 } })).toEqual([])
    expect(await role({ machine: 'club-kit' })).toEqual([])
  })
})
