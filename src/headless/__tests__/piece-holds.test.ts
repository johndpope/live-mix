// A piece held to what a person said before: what it does again that they said
// was wrong is told while the piece is read, and the piece is made all the same.

import { matterOfWords } from '../listening/tellings'
import { describe, expect, it } from 'vitest'

import { type Lesson } from '../listening/lessons'
import { holdsBroken } from '../piece/holds'
import { type Piece } from '../piece/format'
import { pieceOf, STRICT } from './piece-support'

const SHORT = 'the phrases are cut too short'

const lesson = (its: Partial<Lesson> = {}): Lesson => ({
  ...{ matter: matterOfWords(SHORT), words: SHORT, scope: { of: 'piece' } },
  ...{ standing: 2, times: 3, works: ['harbour', 'low-tide', 'night-ferry'] },
  ...{ versions: ['harbour@2', 'low-tide@1', 'night-ferry@1'], parts: ['pad'], turn: 3 },
  ...its,
})

/** A piece whose parts are cut into strokes, with one that is held through a bar. */
const cutUp = (): Promise<Piece> =>
  pieceOf({
    ...{ feel: STRICT, key: 'A minor', seed: 7 },
    parts: {
      pad: 'felt-piano',
      keys: { sound: 'felt-piano' },
      low: { sound: 'organ', role: 'bass' },
    },
    sections: {
      A: {
        bars: 2,
        play: {
          pad: 'C4:0.25 r:0.75 E4:0.25 r:0.75 | G4:0.25 r:0.75 A4:0.25 r:0.75',
          keys: 'C5:0.25 r:0.75 E5:0.25 r:0.75 | G5:0.25 r:0.75 A5:0.25 r:0.75',
          low: 'C2:4 | G2:4',
        },
      },
    },
    form: 'A',
  })

describe('a piece held to a lesson that can be measured', () => {
  it('says which part is cut too short, in their own words', async () => {
    const [issue, ...rest] = holdsBroken(await cutUp(), [
      lesson({ scope: { of: 'parts', parts: ['pad'] } }),
    ])
    expect(rest).toEqual([])
    expect(issue.path).toBe('parts.pad')
    expect(issue.message).toContain(`they said "${SHORT}" of pad`)
    expect(issue.message).toContain('the longest pad sounds without a break')
  })

  it('hears notes that a pedal has ring on into each other as one phrase', async () => {
    const strokes = 'C4:0.25 r:0.75 E4:0.25 r:0.75 G4:0.25 r:0.75 C5:0.25 r:0.75'
    /** What is said of an instrument with a pedal of its own, and of one that its notes are held for. */
    const saidOf = async (pedal: string): Promise<(string | undefined)[]> => {
      const piece = await pieceOf({
        ...{ feel: STRICT, key: 'C major', seed: 7 },
        parts: { pad: { sound: 'felt-piano', pedal }, keys: { sound: 'tine-piano', pedal } },
        sections: { A: { bars: 2, play: { pad: `${strokes} | ${strokes}`, keys: strokes } } },
        form: 'A',
      })
      return ['pad', 'keys'].map(
        (part) => holdsBroken(piece, [lesson({ scope: { of: 'parts', parts: [part] } })])[0]?.path,
      )
    }
    expect(await saidOf('off')).toEqual(['parts.pad', 'parts.keys'])
    expect(await saidOf('bars')).toEqual([undefined, undefined])
  })

  it('leaves the piece alone where the lesson is of another part', async () => {
    expect(
      holdsBroken(await cutUp(), [lesson({ scope: { of: 'parts', parts: ['low'] } })]),
    ).toEqual([])
  })

  it('looks at every part that it was said of, and at no other', async () => {
    const [issue] = holdsBroken(await cutUp(), [
      lesson({ scope: { of: 'parts', parts: ['low', 'keys'] } }),
    ])
    expect(issue.path).toBe('parts.keys')
    expect(issue.message).toContain(`they said "${SHORT}" of low and keys`)
    expect(issue.message).not.toContain('the longest pad')
  })

  it('leaves a part that sounds through a bar alone', async () => {
    const issues = holdsBroken(await cutUp(), [lesson()])
    expect(issues).toHaveLength(1)
    expect(issues[0].message).not.toContain('the longest low sounds')
  })

  it('names the parts that break one widened to the whole piece, and counts the rest', async () => {
    const [issue] = holdsBroken(await cutUp(), [lesson()])
    expect(issue.path).toBe('')
    expect(issue.message).toContain('the longest pad sounds without a break')
    expect(issue.message).toContain('the longest keys sounds without a break')
  })

  it('tells it as mended, so nothing of it stops the piece being made', async () => {
    const issues = holdsBroken(await cutUp(), [lesson()])
    expect(issues.map(({ kind }) => kind)).toEqual(['mended'])
  })

  it('answers nothing for a piece that breaks none of them', async () => {
    const whole = await pieceOf({
      ...{ feel: STRICT, key: 'A minor', seed: 7 },
      parts: { pad: 'felt-piano' },
      sections: { A: { bars: 2, play: { pad: 'C4:4 | G4:4' } } },
      form: 'A',
    })
    expect(holdsBroken(whole, [lesson()])).toEqual([])
  })

  it('answers nothing where there is no piece, which has its own issues', () => {
    expect(holdsBroken(null, [lesson()])).toEqual([])
  })

  it('answers nothing for a matter nothing here measures', async () => {
    const thin = lesson({ matter: matterOfWords('the sound is thin'), words: 'the sound is thin' })
    expect(holdsBroken(await cutUp(), [thin])).toEqual([])
  })

  it.each([
    'the phrases are too short',
    'phrases cut too short',
    'cut too short',
    'timing: too short',
    'chopped up',
  ])('answers to the same matter said as "%s"', async (words) => {
    const issues = holdsBroken(await cutUp(), [
      lesson({ matter: matterOfWords(words), words, scope: { of: 'parts', parts: ['pad'] } }),
    ])
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toContain('the longest pad sounds without a break')
  })

  it('holds every part of the role it was widened to', async () => {
    const strokes = await pieceOf({
      ...{ feel: STRICT, key: 'A minor', seed: 7 },
      parts: { low: { sound: 'organ', role: 'bass' }, pad: 'felt-piano' },
      sections: {
        A: {
          bars: 2,
          play: {
            low: 'C2:0.25 r:0.75 E2:0.25 r:0.75 | G2:0.25 r:0.75 A2:0.25 r:0.75',
            pad: 'C4:4 | G4:4',
          },
        },
      },
      form: 'A',
    })
    const [issue, ...rest] = holdsBroken(strokes, [lesson({ scope: { of: 'role', role: 'bass' } })])
    expect(rest).toEqual([])
    expect(issue.message).toContain('the longest low sounds without a break')
    expect(issue.message).not.toContain('the longest pad sounds')
  })

  it('leaves the parts of other roles alone', async () => {
    expect(holdsBroken(await cutUp(), [lesson({ scope: { of: 'role', role: 'bass' } })])).toEqual(
      [],
    )
  })

  it('measures nothing for a lesson said of a section or of one finished piece', async () => {
    const piece = await cutUp()
    expect(holdsBroken(piece, [lesson({ scope: { of: 'sections', sections: ['A'] } })])).toEqual([])
    expect(holdsBroken(piece, [lesson({ scope: { of: 'work', work: 'harbour' } })])).toEqual([])
  })

  it('answers for no more lessons than it holds, and counts the rest', async () => {
    const many = Array.from({ length: 6 }, (_, at) =>
      lesson({ scope: { of: 'parts', parts: [at % 2 === 0 ? 'pad' : 'keys'] }, words: SHORT }),
    )
    const issues = holdsBroken(await cutUp(), many, 2)
    expect(issues).toHaveLength(3)
    expect(issues[2].message).toBe('and 4 more they have said before')
  })
})
