// What was made here before is found again by what it was called: beside what a
// person owns and what comes with the package, or by itself when only that is
// asked for.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { dying, hertz, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { madeId } from '../../library/__tests__/made-sounds'
import { dataOfMade, findMade, listedLine, madeSounds } from '../tools/find-made'
import { findSoundsTool } from '../tools/find-sounds'
import { memoryWorks } from '../tools/memory-works'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type ListedWork, type Works } from '../tools/works'
import { hostOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

// The first words that are asked load all that can be found by words.
vi.setConfig({ testTimeout: 30_000 })

type Made = JsonObject & { readonly seconds?: number }

/** Works with these sounds in them, one after another, by their titles and what their documents say beside those. */
async function worksOf(...sounds: readonly (readonly [title: string, its?: Made])[]) {
  const works = memoryWorks()
  for (const [title, { seconds = 2, ...document } = {}] of sounds) {
    const work = workOf(title, 1, 'sound')
    const { report } = work
    await works.keep(
      {
        ...work,
        document: { ...work.document, ...document },
        report: { ...report, whole: { ...report.whole, seconds } },
      },
      [soundOf(1)],
    )
  }
  return works
}

const titles = (found: readonly ListedWork[]): string[] => found.map(({ title }) => title)

const work = (over: Partial<ListedWork> = {}): ListedWork => ({
  ...{ name: 'rain', kind: 'sound', title: 'Rain', versions: [1], document: {}, seconds: 2 },
  ...over,
})

describe('one that was made, in a list', () => {
  it('begins with its newest version, and says which others there are', () => {
    expect(listedLine(work())).toBe('rain@1 "Rain": a sound that was made here, 2 s')
    expect(listedLine(work({ versions: [1, 2] }))).toBe(
      'rain@2 "Rain": a sound that was made here, 2 s, the newest of versions 1 and 2',
    )
    expect(listedLine(work({ versions: [1, 2, 3, 5] }))).toBe(
      'rain@5 "Rain": a sound that was made here, 2 s, the newest of versions 1 to 3 and 5',
    )
    expect(dataOfMade(work({ versions: [1, 2] }))).toEqual({
      ...{ id: 'rain@2', kind: 'sound', title: 'Rain' },
    })
  })

  it('is a draft where it was not made yet', () => {
    const draft = work({ versions: [], seconds: undefined })
    expect(listedLine(draft)).toBe('rain@draft "Rain": a sound that was not made yet')
    expect(dataOfMade(draft).id).toBe('rain@draft')
  })
})

describe('all that was made', () => {
  it('is listed with the last one first, whatever it is', async () => {
    const works = await worksOf(['Rain on tin'], ['Door'])
    await works.keep(workOf('Harbour at six'), [soundOf(1)])
    await works.draft({ kind: 'sound', title: 'Thunder', document: {} })
    const { text, data } = await findMade(works)
    expect(text.split('\n')).toEqual([
      'Made here, the last one first:',
      '- thunder@draft "Thunder": a sound that was not made yet',
      '- harbour-at-six@1 "Harbour at six": a piece that was made here, 0.01 s',
      '- door@1 "Door": a sound that was made here, 2 s',
      '- rain-on-tin@1 "Rain on tin": a sound that was made here, 2 s',
      '',
      'describe_sounds tells all of any, with the document it was made from.',
    ])
    expect(data).toEqual({
      made: [
        { id: 'thunder@draft', kind: 'sound', title: 'Thunder' },
        { id: 'harbour-at-six@1', kind: 'piece', title: 'Harbour at six' },
        { id: 'door@1', kind: 'sound', title: 'Door' },
        { id: 'rain-on-tin@1', kind: 'sound', title: 'Rain on tin' },
      ],
    })
  })

  it('is no more than was asked for, and then says how many there are', async () => {
    const works = await worksOf(['One'], ['Two'], ['Three'])
    const heading = async (limit: number) => (await findMade(works, '', limit)).text.split('\n')[0]
    expect(await heading(2)).toBe('Made here, 2 of 3, the last one first:')
    expect(await heading(3)).toBe('Made here, the last one first:')
  })

  it('is found by its words, wherever it says them, in any of their forms', async () => {
    const works = await worksOf(
      ['Rain on tin', { tags: ['weather'] }],
      ['Gutter', { about: 'A roof in the rain, heard from below.' }],
      ['Door', { tags: ['wood', 'heavy doors'] }],
    )
    const found = async (text: string) =>
      ((await findMade(works, text)).data as { made: { title: string }[] }).made.map(
        ({ title }) => title,
      )
    expect(await found('rain')).toEqual(['Gutter', 'Rain on tin'])
    // "The" and "some" say nothing, and every other word has to be there.
    expect(await found('some rain on the roof')).toEqual(['Gutter'])
    expect(await found('weather')).toEqual(['Rain on tin'])
    expect(await found('heavy door')).toEqual(['Door'])
    expect(await found('rain door')).toEqual([])
  })

  it('says so where there is nothing, or nothing with these words', async () => {
    expect(await findMade(memoryWorks())).toEqual({
      text: 'Nothing was made here yet. make_music makes a piece, and make_sound a sound.',
      data: { made: [] },
    })
    expect(await findMade(await worksOf(['Door']), 'whale')).toEqual({
      text: 'Nothing that was made here has "whale" in its title or its tags. Without "text" all of it is listed.',
      data: { made: [] },
    })
  })
})

describe('the sounds that were made, beside what else is found', () => {
  const asked = async (works: Works, ...of: Parameters<typeof madeSounds>[1][]) =>
    Promise.all(of.map(async (one) => titles(await madeSounds(works, one))))

  it('are the last three that have all the words', async () => {
    const works = await worksOf(['Rain 1'], ['Rain 2'], ['Door'], ['Rain 3'], ['Rain 4'])
    expect(await asked(works, { text: 'rain' }, { text: 'door' }, { text: 'rain door' })).toEqual([
      ['Rain 4', 'Rain 3', 'Rain 2'],
      ['Door'],
      [],
    ])
  })

  it('are none where no word says anything', async () => {
    const works = await worksOf(['Rain'])
    expect(await asked(works, {}, { text: '' }, { text: 'the some' })).toEqual([[], [], []])
  })

  it('are no pieces and no drafts, which have no sound to play', async () => {
    const works = await worksOf(['Rain'])
    await works.keep(workOf('Rain again'), [soundOf(1)])
    await works.draft({ kind: 'sound', title: 'Rain to come', document: {} })
    expect(await asked(works, { text: 'rain' })).toEqual([['Rain']])
  })

  it('are of the kind that was asked for', async () => {
    const works = await worksOf(['Rain bed', { loop: true }], ['Rain drop'])
    const kinds = ['loop', 'one-shot', 'recipe', 'instrument', 'effect'] as const
    const of = kinds.map((kind) => ({ text: 'rain', kind }))
    expect(await asked(works, ...of)).toEqual([
      ['Rain bed'],
      ['Rain drop'],
      ['Rain drop', 'Rain bed'],
      [],
      [],
    ])
  })

  it('last as long as was asked for', async () => {
    const works = await worksOf(['Rain short', { seconds: 1 }], ['Rain long', { seconds: 8 }])
    const of = [
      [0, 1],
      [1, 8],
      [2, 7.9],
      [8, 60],
    ].map(([least, most]) => ({ text: 'rain', seconds: [least, most] as const }))
    expect(await asked(works, ...of)).toEqual([
      ['Rain short'],
      ['Rain long', 'Rain short'],
      [],
      ['Rain long'],
    ])
  })
})

describe('a search for a sound', () => {
  const LIBRARY = libraryOf({
    '/home/me/Packs': [
      listed('Field/Footsteps On Gravel.wav', { number: 1, seconds: 9 }),
      listed('Field/Gate.wav', { number: 2, seconds: 3 }),
    ],
  })
  const find = async (args: JsonObject, works: Works, library = true): Promise<ToolAnswer> =>
    callTool(findSoundsTool, args, hostOf({ works, ...(library && { library: LIBRARY }) }))
  const headings = ({ text }: ToolAnswer): string[] =>
    text.split('\n\n').map((part) => part.split('\n')[0])

  it("tells of what was made between a person's own and what comes with the package", async () => {
    const works = await worksOf(['Footsteps on wet gravel'], ['Door'])
    const answer = await find({ text: 'footsteps on gravel' }, works)
    expect(headings(answer).slice(0, 3)).toEqual([
      'In the library:',
      'Made here before:',
      'What comes with Live Mix:',
    ])
    expect(answer.text).toContain(
      '- footsteps-on-wet-gravel@1 "Footsteps on wet gravel": a sound that was made here, 2 s',
    )
    expect(answer.text).not.toContain('door@1')
    expect(answer.data).toMatchObject({
      library: [{ id: madeId(1) }],
      made: [{ id: 'footsteps-on-wet-gravel@1', kind: 'sound', title: 'Footsteps on wet gravel' }],
    })
    // What a person owns is the example where there is any.
    expect(answer.text).toContain(`A part plays one with {"sound":"${madeId(1)}"}.`)
  })

  it('has it for an example where nothing of a person is it', async () => {
    const works = await worksOf(['Zibble'])
    const answer = await find({ text: 'zibble' }, works)
    expect(headings(answer)).toEqual([
      'Nothing in the library is that.',
      'Made here before:',
      'A part plays one with {"sound":"zibble@1"}. describe_sounds has all that is known of any.',
    ])
    expect(answer.data).toEqual({
      ...{ library: [], builtIn: [] },
      made: [{ id: 'zibble@1', kind: 'sound', title: 'Zibble' }],
    })
  })

  it('tells of no more of them than was asked for', async () => {
    const works = await worksOf(['Zibble 1'], ['Zibble 2'])
    const { data } = await find({ text: 'zibble', limit: 1 }, works)
    expect((data as { made: unknown[] }).made).toHaveLength(1)
  })

  it.each<[string, JsonObject]>([
    ["only a person's own are asked for", { from: 'library' }],
    ['only what comes with the package is', { from: 'built-in' }],
    ['it is to lie in a folder', { in: 'Packs' }],
    ['it is to be like another', { like: 'Gate' }],
  ])('leaves it out where %s', async (_, args) => {
    const works = await worksOf(['Gate'])
    const answer = await find({ text: 'gate', ...args }, works)
    expect(answer.text).not.toContain('gate@1')
    expect(answer.data).not.toHaveProperty('made')
  })

  it('lists only that where it is asked for, with no library as well', async () => {
    const works = await worksOf(['Gate'], ['Door'])
    for (const library of [true, false]) {
      expect((await find({ from: 'made' }, works, library)).text).toContain(
        'Made here, the last one first:\n- door@1',
      )
      const { data } = await find({ from: 'made', text: 'gate' }, works, library)
      expect(data).toEqual({ made: [{ id: 'gate@1', kind: 'sound', title: 'Gate' }] })
    }
    // As many as any search answers with, unless more are asked for.
    const many = await worksOf(...Array.from({ length: 9 }, (_, i) => [`Gate ${i + 1}`] as const))
    expect((await find({ from: 'made' }, many)).text).toContain('Made here, 8 of 9,')
    expect((await find({ from: 'made', limit: 9 }, many)).text).toContain('Made here, the last')
  })

  it('says which notes a part can ask a sound for that has one of its own', async () => {
    const works = memoryWorks()
    const rung = { channels: [shaped(tone(0.5, hertz(69)), dying(0.5))], sampleRate: RATE }
    const goesRound = workOf('Bowl that sings', 1, 'sound')
    // One whose file is gone is told of all the same.
    await works.keep(workOf('Bowl that is gone', 1, 'sound'), [])
    await works.keep({ ...goesRound, document: { ...goesRound.document, loop: true } }, [rung])
    await works.keep(workOf('Bowl of grit', 1, 'sound'), [soundOf(1)])
    await works.keep(workOf('Bowl', 1, 'sound'), [rung])
    const newestFirst = [
      '- bowl@1 "Bowl": a sound that was made here, 0.01 s, plays A2 to A6',
      '- bowl-of-grit@1 "Bowl of grit": a sound that was made here, 0.01 s',
      '- bowl-that-sings@1 "Bowl that sings": a sound that was made here, 0.01 s',
      '- bowl-that-is-gone@1 "Bowl that is gone": a sound that was made here, 0.01 s',
    ]
    // Beside what ships, a search tells of the three newest.
    for (const [asked, told] of [
      [{ text: 'bowl' }, 3],
      [{ from: 'made' }, 4],
    ] as const) {
      const { text } = await callTool(findSoundsTool, asked, hostOf({ works }))
      const said = text.split('\n').filter((line) => line.includes('that was made here, '))
      expect(said, JSON.stringify(asked)).toEqual(newestFirst.slice(0, told))
    }
  })

  it('refuses what says nothing of it', async () => {
    const works = await worksOf(['Gate'])
    const refusal = async (args: JsonObject, library?: boolean) => {
      const { text, failed } = await find({ from: 'made', ...args }, works, library)
      expect(failed).toBe(true)
      return text
    }
    expect(await refusal({ kind: 'loop' })).toBe(
      '"kind" does not go with "from": "made". What was made here is looked for by "text" alone, the words of its title and its tags.',
    )
    const others = { in: 'Packs', like: 'Gate', kind: 'loop', seconds: [0, 1], tempo: 90, key: 'C' }
    expect(await refusal(others)).toContain(
      '"in", "like", "kind", "seconds", "tempo" and "key" do not go with "from": "made".',
    )
    expect(await refusal({ in: 'Packs' }, false)).toContain('"in" does not go with')
  })
})
