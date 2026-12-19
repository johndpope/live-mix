// The pages of the guide, which a script makes of the Markdown under skills/:
// that those which are committed are what it makes today, and that it takes no
// page that a reader could not find, open or afford. Whether what a page says
// is true, is for the test of its examples. A list of names that is written by
// hand is held to the code here.

import { describe, expect, it } from 'vitest'

// @ts-expect-error: plain ESM build script without types.
import * as script from '../../../scripts/gen-guide.mjs'
import { SPACES } from '../../game/spaces'
import { type GuidePage } from '../tools/guide/page'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'

interface Guide {
  readonly files: ReadonlyMap<string, string>
  readonly pages: readonly GuidePage[]
  readonly problems: readonly string[]
}

const { guideOf, staleOutputs } = script as unknown as {
  guideOf: (
    files: ReadonlyMap<string, string>,
    kinds?: Readonly<Record<string, string>>,
  ) => Promise<Guide>
  staleOutputs: () => Promise<readonly string[]>
}

/** Files under skills/ by their path from there. */
type Files = Readonly<Record<string, string>>

const HEAD = ['name: play-a-tune', 'description: Plays a tune. Use it when someone asks for one.']

const skill = (body: string, head: readonly string[] = HEAD): string =>
  ['---', ...head, '---', '', body].join('\n')

/** What a skill says of the tools it needs. */
const tools = (...said: readonly string[]): string =>
  ['<!-- getting the tools -->', ...said, '<!-- /getting the tools -->'].join('\n\n')

const TUNE = `# Play a tune

A tune is a line of notes. It can be short.

${tools('Look for a piano.')}

Read [how a line is written](references/notes.md) first, then [loudness](references/loudness.md).
See [the standard](https://example.org/notes.md) as well.
`

/** How the skill for music says that the tools are got, which is how every skill says it. */
const GETTING = tools('Type it, and ask first:', '```sh install\nnpm install it\n```')
const MUSIC = skill(`# Make music\n\nAll of it.\n\n${GETTING}\n`, [
  'name: make-music',
  'description: Makes music.',
])

/** A skill that has nothing wrong with it. */
const WHOLE: Files = {
  'play-a-tune/SKILL.md': skill(TUNE),
  'play-a-tune/references/loudness.md': '# How loud\n\nHow hard is a note struck? In words.\n',
  'play-a-tune/references/notes.md':
    '# Notes\n\nA note is a letter and a number, in [a tune](../SKILL.md).\n',
}

const made = (files: Files, kinds?: Readonly<Record<string, string>>): Promise<Guide> =>
  guideOf(new Map(Object.entries(files)), kinds)

const textOf = ({ pages }: Guide, topic: string): string | undefined =>
  pages.find((page) => page.topic === topic)?.text

describe('the pages of the guide that are committed', () => {
  it('are what scripts/gen-guide.mjs makes of the Markdown today', async () => {
    expect(await staleOutputs()).toEqual([])
  }, 60_000)

  it('name every place that a sound can be heard in, and no other', () => {
    const { text = '' } = GUIDE_PAGES.find(({ topic }) => topic === 'more-sound-kinds') ?? {}
    const [, places = ''] = /puts the whole sound in a place: (.+?)\./.exec(text) ?? []
    expect([...places.matchAll(/`([^`]+)`/g)].map(([, name]) => name)).toEqual(Object.keys(SPACES))
  })
})

describe('a page of the guide', () => {
  it('is made of each file, in the order in which its skill names them, and a link is a topic', async () => {
    const { pages, problems } = await made(WHOLE)
    expect(problems).toEqual([])
    expect(pages.map(({ topic }) => topic)).toEqual(['play-a-tune', 'notes', 'loudness'])
    const [tune, notes, loudness] = pages.map(({ text }) => text)
    expect(tune).toBe(`# Play a tune

A tune is a line of notes. It can be short.

Read how a line is written (topic "notes") first, then topic "loudness".
See [the standard](https://example.org/notes.md) as well.`)
    expect(notes).toBe(
      '# Notes\n\nA note is a letter and a number, in a tune (topic "play-a-tune").',
    )
    expect(loudness).toBe('# How loud\n\nHow hard is a note struck? In words.')
  })

  it('that comes first is that of the skill for music, and it lists by what they say first all that it does not name', async () => {
    const { pages, problems } = await made({ 'make-music/SKILL.md': MUSIC, ...WHOLE })
    expect(problems).toEqual([])
    expect(pages.map(({ topic }) => topic)).toEqual([
      ...['make-music', 'play-a-tune', 'notes', 'loudness'],
    ])
    const listed = ({ text }: { text: string }) =>
      text.split('\n').filter((line) => line.startsWith('- '))
    const [tune, notes, loudness] = [
      '- play-a-tune: A tune is a line of notes.',
      '- notes: A note is a letter and a number, in a tune (topic "play-a-tune").',
      '- loudness: How hard is a note struck?',
    ]
    expect(listed(pages[0])).toEqual([tune, notes, loudness])

    const leads = `${MUSIC}\nRead [the notes](../play-a-tune/references/notes.md) first.\n`
    const guide = await made({ 'make-music/SKILL.md': leads, ...WHOLE })
    expect(guide.problems).toEqual([])
    expect(listed(guide.pages[0])).toEqual([tune, loudness])
  })

  it('does not tell how to get the tools, and every skill tells it in the words of the first', async () => {
    const guide = await made({ ...WHOLE, 'make-music/SKILL.md': MUSIC })
    expect(guide.problems).toEqual([])
    for (const { text } of guide.pages) expect(text).not.toMatch(/piano|npm|tools/)
    const tune = guide.files.get('play-a-tune/SKILL.md')
    expect(tune).toBe(WHOLE['play-a-tune/SKILL.md'].replace(tools('Look for a piano.'), GETTING))
    expect(guide.files.get('make-music/SKILL.md')).toBe(MUSIC)
  })

  it('leaves an example as it is written', async () => {
    const example = '```json piece\n{ "title": "[A](b.md) <!-- c -->" }\n```'
    const page = `# Notes\n\nA note is a letter.\n\n${example}\n`
    const guide = await made({ ...WHOLE, 'play-a-tune/references/notes.md': page })
    expect(guide.problems).toEqual([])
    expect(textOf(guide, 'notes')).toContain(example)
  })

  it('has what the code knows of the kinds that it names, in its file as well', async () => {
    const page = (between: string): string =>
      `# Notes\n\nEvery kind.\n\n<!-- kinds: struck, blown -->\n\n${between}<!-- /kinds -->\n\nThe end.\n`
    const kinds = { struck: '## struck\n\nA hit.', blown: '## blown\n\nAir.' }
    const before = page('## struck\n\nAs it was once.\n\n')
    const guide = await made({ ...WHOLE, 'play-a-tune/references/notes.md': before }, kinds)
    expect(guide.problems).toEqual([])
    const whole = page('## struck\n\nA hit.\n\n## blown\n\nAir.\n\n')
    expect(guide.files.get('play-a-tune/references/notes.md')).toBe(whole)
    expect(textOf(guide, 'notes')).toBe(
      '# Notes\n\nEvery kind.\n\n## struck\n\nA hit.\n\n## blown\n\nAir.\n\nThe end.',
    )
  })
})

// --- What is wrong with a page ------------------------------------------------------------

const NOTES = 'play-a-tune/references/notes.md'
const SKILL = 'play-a-tune/SKILL.md'

/** The head of the skill with one line of it changed. */
const headWith = (...head: readonly string[]): Files => ({ ...WHOLE, [SKILL]: skill(TUNE, head) })

describe('a page that nobody could use', () => {
  it.each<[what: string, files: Files, path: string, said: string]>([
    [
      'leads to a page that is not there',
      { ...WHOLE, [NOTES]: '# Notes\n\nA note. See [rests](rests.md).\n' },
      ...([NOTES, 'rests.md'] as const),
    ],
    [
      'is one that its skill never names',
      { ...WHOLE, 'play-a-tune/references/rests.md': '# Rests\n\nA rest is silence.\n' },
      ...(['play-a-tune/references/rests.md', 'play-a-tune/SKILL.md'] as const),
    ],
    [
      'has the name of another page',
      {
        ...WHOLE,
        'notes/SKILL.md': skill(`# Notes\n\nOf another skill.\n\n${tools('Look for a piano.')}\n`, [
          'name: notes',
          'description: Notes.',
        ]),
      },
      ...([NOTES, 'notes/SKILL.md'] as const),
    ],
    [
      'is longer than one call should cost',
      { ...WHOLE, [NOTES]: `# Notes\n\nA note.\n\n${'0123456789'.repeat(600)}\n` },
      ...([NOTES, '6,018 characters'] as const),
    ],
    ['has no title', { ...WHOLE, [NOTES]: 'A note is a letter.\n' }, NOTES, '# '],
    [
      'does not say what it is about before anything else',
      { ...WHOLE, [NOTES]: '# Notes\n\n- A note is a letter.\n' },
      ...([NOTES, 'sentence'] as const),
    ],
    [
      'says what it is about at such length that the list of topics is no list',
      { ...WHOLE, [NOTES]: `# Notes\n\nA note is ${'a letter and '.repeat(12)}a number.\n` },
      ...([NOTES, 'sentence'] as const),
    ],
    [
      'lies where no page is looked for',
      { ...WHOLE, 'play-a-tune/reference/rests.md': '# Rests\n\nA rest is silence.\n' },
      ...(['play-a-tune/reference/rests.md', 'references/'] as const),
    ],
    [
      'opens a mark and never closes it',
      { ...WHOLE, [SKILL]: skill(`${TUNE}\n<!-- getting the tools -->\n\nGet it.\n`) },
      ...([SKILL, '<!-- /getting the tools -->'] as const),
    ],
    [
      'has a mark that means nothing',
      { ...WHOLE, [NOTES]: '# Notes\n\nA note.\n\n<!-- getting the tool -->\n' },
      ...([NOTES, '<!-- getting the tool -->'] as const),
    ],
    [
      'opens a block of code and never closes it',
      { ...WHOLE, [NOTES]: '# Notes\n\nA note.\n\n```notes\nD4:4\n' },
      ...([NOTES, 'not closed'] as const),
    ],
    [
      'has a block of code in other marks, which no test takes out of it',
      { ...WHOLE, [NOTES]: '# Notes\n\nA note.\n\n    D4:4\n' },
      ...([NOTES, '```'] as const),
    ],
  ])('is told of: it %s', async (_, files, path, said) => {
    const { problems } = await made(files)
    expect(problems).toEqual([expect.stringContaining(said)])
    expect(problems[0]).toContain(`skills/${path}`)
  })

  it('is told of: it names a kind that there is none of, or leaves one out', async () => {
    const page = (names: string): Files => ({
      ...WHOLE,
      [NOTES]: `# Notes\n\nKinds.\n\n<!-- kinds: ${names} -->\n\n<!-- /kinds -->\n`,
    })
    const kinds = { struck: '## struck', blown: '## blown' }
    const problemsOf = async (names: string) => (await made(page(names), kinds)).problems
    expect(await problemsOf('struck, blwn, blown')).toEqual([
      expect.stringMatching(/skills\/play-a-tune\/references\/notes\.md.*"blwn"/),
    ])
    expect(await problemsOf('struck')).toEqual([expect.stringContaining('blown')])
    expect(await problemsOf('struck, blown')).toEqual([])
  })
})

describe('a skill that a program would not take', () => {
  it.each<[what: string, files: Files, said: string]>([
    ['has no head', { ...WHOLE, [SKILL]: TUNE }, '---'],
    ['has another name than its folder', headWith('name: a-tune', HEAD[1]), 'play-a-tune'],
    ['has no description', headWith(HEAD[0]), 'description'],
    ['has an empty description', headWith(HEAD[0], 'description:'), 'description'],
    [
      'has a description that is too long',
      headWith(HEAD[0], `description: ${'a tune '.repeat(147)}`),
      '1,028',
    ],
    ['has a field of its own', headWith(...HEAD, 'topics: notes'), 'topics'],
    [
      'has a text that is something else in YAML',
      headWith(HEAD[0], 'description: Plays: a tune.'),
      'quotes',
    ],
    [
      'is too long to be read at once',
      { ...WHOLE, [SKILL]: skill(`${TUNE}${'\n- a note\n'.repeat(250)}`) },
      '500 lines',
    ],
    [
      'does not say how to get the tools',
      { ...WHOLE, [SKILL]: skill(TUNE.replace(/<!--[^]*-->/, '')) },
      '<!-- getting the tools -->',
    ],
  ])('is told of: it %s', async (_, files, said) => {
    const { problems } = await made(files)
    expect(problems).toEqual([expect.stringContaining(said)])
    expect(problems[0]).toContain(`skills/${SKILL}`)
  })

  it.each(['Play-a-tune', 'play--a-tune', 'play-', 'play_a_tune', 'p'.repeat(65)])(
    'is told of: it is called %s',
    async (name) => {
      const body = `# Play\n\nA tune.\n\n${tools('Look for a piano.')}\n`
      const { problems } = await made({
        [`${name}/SKILL.md`]: skill(body, [`name: ${name}`, HEAD[1]]),
      })
      expect(problems).toEqual([expect.stringContaining('name')])
    },
  )

  it('is not told of where it says all that the specification lets it say', async () => {
    const { problems } = await made(
      headWith(
        ...HEAD,
        'license: MIT',
        'compatibility: "Needs the tools: see below"',
        'allowed-tools: Read',
        'metadata:',
        '  author: someone',
      ),
    )
    expect(problems).toEqual([])
  })
})
