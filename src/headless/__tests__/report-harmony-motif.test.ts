// A motif is written once and played in several places. A note of it that is
// wrong in one of them may be right in the others, so what is said to be done
// leaves the motif as it is, and the change writes its notes out in that one
// section.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { checkPiece } from '../piece/check'
import { type BeatNote } from '../music'
import { changed, type Told, toldOf } from './harmony-support'
import { finderOf } from './piece-support'

const HOME = 'D4:1.5 F4:.5 A4:1 G4:1 | E4:2 C#4:2'
/** What the keys hold: with the C sharp of the motif, and beside it. */
const WITH = '[D3 A3]:4 | [A2 E3 A3]:4'
const BESIDE = '[D3 A3]:4 | [C3 G3 C4]:4'

/** What is told of sections of a tune over keys: two bars each, or as many as the keys hold. */
const heard = (
  sections: Readonly<Record<string, readonly [play: JsonObject | JsonValue, keys: string]>>,
  home = HOME,
): Promise<Told> => {
  const plays = Object.entries(sections).map(([name, [play, keys]]) => {
    const its = play !== null && typeof play === 'object' && 'tune' in play ? play : { tune: play }
    return [name, { bars: keys.split('|').length, play: { keys, ...its } }] as const
  })
  const parts = new Set(plays.flatMap(([, { play }]) => Object.keys(play)))
  return toldOf({
    key: 'D minor',
    parts: Object.fromEntries(
      [...parts].map((name) => [name, { sound: name === 'keys' ? 'felt-piano' : 'flute' }]),
    ),
    motifs: { home },
    sections: Object.fromEntries(plays),
  })
}

/** What a part plays in a section, note by note. */
async function notesIn(document: JsonObject, section: string): Promise<readonly BeatNote[]> {
  const { piece } = await checkPiece(document, { finder: finderOf() })
  const [line] = piece?.form.find(({ name }) => name === section)?.lines.get('tune') ?? []
  return line.kind === 'notes' ? line.notes : []
}

const WRITE = 'Write C4 or D4 for Db4 in H, bar 2, beat 3'
const LEAVE = 'Leave the motif "home" as it is, since'
const OUT = 'D4:1.5 F4:.5 A4:1 G4:1 | E4:2 C4:2'

describe('a wrong note of a motif that is right in another section', () => {
  it('is another one there alone: the change writes the motif out', async () => {
    const told = await heard({ B: ['home', WITH], D: ['home', WITH], H: ['home', BESIDE] })
    expect(told.problems.map(({ how, try: change }) => ({ how, change }))).toEqual([
      {
        how: `${WRITE}. ${LEAVE} B and D play it as well, and write its notes out in H`,
        change: { sections: { H: { play: { tune: OUT } } } },
      },
    ])
    expect((await toldOf(changed(told, told.problems[0]))).problems).toEqual([])
  })

  it('leaves the other lines of the part, and rests where the motif is over', async () => {
    const [low, long] = ['r:4 | r:4', '[D3 A3]:4 | [C3 G3 C4]:4 | [D3 A3]:4']
    const lines = await heard({ B: ['home', WITH], H: [['home', low], BESIDE] })
    expect(lines.problems[0].try).toEqual({ sections: { H: { play: { tune: [OUT, low] } } } })
    for (const [home, right] of [
      [HOME, `${OUT} | r:4`],
      [HOME.replace(' |', ''), `${OUT.replace(' |', '')} r:4`],
    ]) {
      const told = await heard({ B: ['home', WITH], H: ['home', long] }, home)
      expect(told.problems[0].try).toEqual({ sections: { H: { play: { tune: right } } } })
      // All of it is as it was but for the one note.
      const [was, is] = [
        await notesIn(told.document, 'H'),
        await notesIn(changed(told, told.problems[0]), 'H'),
      ]
      expect(is).toEqual(was.map((each) => (each.note === 61 ? { ...each, note: 60 } : each)))
    }
  })

  it('is told with all that is wrong of it in that section', async () => {
    const home = 'D4:1.5 F4:.5 A4:1 G4:1 | C#4:1 E4:1 C#4:2'
    const told = await heard({ B: ['home', WITH], H: ['home', BESIDE] }, home)
    expect(told.problems[0].try).toEqual({
      sections: { H: { play: { tune: 'D4:1.5 F4:.5 A4:1 G4:1 | C4:1 E4:1 C4:2' } } },
    })
  })

  it('has no change where the motif is turned there, and is told so all the same', async () => {
    const told = await heard({ B: ['home', WITH], H: [{ motif: 'home', up: 7 }, BESIDE] })
    expect(told.problems.map(({ how, try: change }) => ({ how, change }))).toEqual([
      {
        how: `Write C5 or D5 for Db5 in H, bar 2, beat 3. ${LEAVE} B plays it as well, and write its notes out in H`,
      },
    ])
  })

  it('names another part that plays the motif in that very section', async () => {
    const both = { tune: 'home', bells: { motif: 'home', up: 9 } }
    const told = await heard({ H: [both, BESIDE] })
    expect(told.problems[0].how).toBe(
      `${WRITE}. ${LEAVE} "bells" plays it as well, and write its notes out in H`,
    )
  })
})

describe('a wrong note of a motif that is right nowhere else', () => {
  it.each<[string, Parameters<typeof heard>[0], string]>([
    ['one section alone plays it', { B: ['D4:4 | E4:4', WITH], H: ['home', BESIDE] }, WRITE],
    [
      'it is wrong in all of them',
      { G: ['home', BESIDE], H: ['home', BESIDE] },
      `${WRITE.replace('H', 'G')}; ${WRITE.replace('W', 'w')}`,
    ],
  ])('is told as any other where %s', async (_, sections, how) => {
    const { problems } = await heard(sections)
    expect(problems.map((each) => [each.how, each.try])).toEqual([[how, undefined]])
  })
})
