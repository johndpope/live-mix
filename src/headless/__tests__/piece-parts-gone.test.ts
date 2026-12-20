// A part that a change takes out. What the sections say of it goes with it, so a few of
// the parts are heard alone by naming the others once. What another part needs of it is
// not given up in silence.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'

const BAND: JsonObject = {
  parts: {
    keys: { sound: 'felt-piano', send: 'hall' },
    low: { sound: 'string-bass', group: 'deep' },
    'low.bows': { sound: 'chamber-strings', group: 'deep' },
    drums: { sound: 'drum-kit' },
  },
  groups: { deep: { level: -1 } },
  spaces: { hall: { device: 'hall-reverb' } },
  sections: {
    A: {
      bars: 2,
      play: {
        keys: 'C4:4 | E4:4',
        low: 'C2:4 | C2:4',
        'low.bows': '[C3 G3]:4 | [C3 G3]:4',
        drums: { steps: { kick: 'x...x...x...x...' } },
      },
      pedal: { keys: 'bars' },
      moves: { 'low.level': [-6, 0], 'low.bows.level': [0, -6], 'deep.level': [0, 1] },
    },
    B: { like: 'A', play: { low: 'F2:4 | F2:4' }, moves: { 'keys.pan': [0, 0.3] } },
  },
  form: 'A B',
}

const taken = async (
  parts: JsonObject,
  more: JsonObject = {},
  band = BAND,
): Promise<{ sections: Record<string, JsonObject>; said: string[]; wrong: string[] }> => {
  const { document, issues } = changePiece(band, { ...more, parts })
  const read = await checkPiece(document)
  return {
    sections: document.sections as Record<string, JsonObject>,
    said: issues.map(issueLine),
    wrong: [...issues, ...read.issues].filter(({ kind }) => kind === 'wrong').map(issueLine),
  }
}

describe('a part that is taken out', () => {
  it('takes along what the sections play and move of it, and is told in one line', async () => {
    const { sections, said, wrong } = await taken({ low: null })
    expect(wrong).toEqual([])
    expect(sections.A).toMatchObject({ play: { keys: 'C4:4 | E4:4' }, pedal: { keys: 'bars' } })
    expect(sections.A.play).not.toHaveProperty('low')
    // The other part of its group has a name that begins with its own.
    expect(sections.A.moves).toEqual({ 'low.bows.level': [0, -6], 'deep.level': [0, 1] })
    expect(sections.B.play).toEqual({})
    expect(said).toEqual([
      'parts: "low" went, with all that the sections play, pedal and move of it',
    ])
  })

  it('takes along how it is pedalled', async () => {
    const { sections, wrong } = await taken({ keys: null })
    expect(wrong).toEqual([])
    expect(sections.A.pedal).toEqual({})
    expect(sections.B.moves).toEqual({})
  })

  it('goes with several others, which are counted', async () => {
    const { said, wrong } = await taken({ low: null, 'low.bows': null, drums: null, bell: null })
    expect(wrong).toEqual([])
    expect(said).toContain(
      'parts: "low", "low.bows" and "drums" went, with all that the sections play, pedal and move of them',
    )
    const band = { ...BAND, parts: { ...(BAND.parts as JsonObject), hiss: { sound: 'vinyl' } } }
    const five = await taken({ low: null, 'low.bows': null, drums: null, hiss: null }, {}, band)
    expect(five.said).toContain(
      'parts: 4 parts went, with all that the sections play, pedal and move of them',
    )
  })

  it('is refused as before where another part makes room for it, with the way out', async () => {
    const parts = { ...(BAND.parts as Record<string, JsonObject>) }
    const band = {
      ...BAND,
      parts: { ...parts, 'low.bows': { ...parts['low.bows'], duck: 'kick' } },
    }
    const { wrong } = await taken({ drums: null }, {}, band)
    expect(wrong).toEqual([
      expect.stringContaining(
        'parts.low.bows.duck: there is no part and no drum "kick", and with "duck": null this one makes room for none',
      ),
    ])
    expect((await taken({ drums: null, 'low.bows': { duck: null } }, {}, band)).wrong).toEqual([])
  })

  it('is told nothing of where the change itself takes out all that is played of it', async () => {
    const { sections, said, wrong } = await taken(
      { drums: null },
      { sections: { A: { play: { drums: null } } } },
    )
    expect([...wrong, ...said]).toEqual([])
    expect(sections.A.play).not.toHaveProperty('drums')
  })

  it('is refused where the change itself has a section play it', async () => {
    const { wrong } = await taken({ low: null }, { sections: { B: { play: { low: 'G2:4' } } } })
    expect(wrong).toEqual([expect.stringContaining('sections.B.play.low: there is no part "low"')])
  })
})
