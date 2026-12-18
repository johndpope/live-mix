// Every example in the skills, and so in the guide, sent as an agent would send
// it: what is wrong with the answer is wrong with the page. And every tool,
// sound and page that a text names in passing is there. What an example can
// be, and which sounds it may name, is in guide-support.ts and
// guide-sounds.ts.

import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { HEADLESS_TOOLS } from '../tools/list'
import { problemsIn, STILL_TO_COME, writtenPages } from './guide-support'
import { readAssetsFromSource } from './support'

// The first page on games makes a piece, plays half a minute of a game with it and writes its files.
vi.setConfig({ testTimeout: 120_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const pageAt = (path: string | undefined): string =>
  writtenPages().find(([each]) => each === path)?.[1] ?? ''

/** The page with the code that a game has, and the one before it, which bakes what that code plays. */
const CODE = 'make-game-audio/references/game-code.md'
const GOES_ON: Readonly<Record<string, string>> = { [CODE]: 'make-game-audio/SKILL.md' }

describe('the pages under skills/', () => {
  it.each(writtenPages())(
    'have examples that do what they say, and name what there is: %s',
    async (path, text) => {
      expect(await problemsIn(text, pageAt(GOES_ON[path]))).toEqual([])
    },
  )

  it('have code for a page of a game that the command beside it makes into one module', async () => {
    const text = pageAt(CODE)
    const [, code = ''] = /```js\n(.+?)```/s.exec(text) ?? []
    const [, flags = ''] = /`esbuild (.+?)`/.exec(text) ?? []
    const { outputFiles } = await build({
      ...Object.fromEntries(
        flags.split(' ').map((flag) => {
          const [name, value = true] = flag.replace(/^--/, '').split('=')
          return [name, value]
        }),
      ),
      stdin: { contents: code },
      // An install has the package under this name, and here are its sources.
      alias: {
        '@kieranklaassen/live-mix/game': fileURLToPath(
          new URL('../../game/index.ts', import.meta.url),
        ),
      },
      write: false,
      logLevel: 'silent',
    })
    expect(outputFiles).toHaveLength(1)
    const [{ text: made }] = outputFiles
    expect(made).toContain('/game_audio/small-station/')
    expect(made).not.toMatch(/^import /m)
    // What it fetches beside itself is not in it, so the page has to say which folders to put there.
    const folders = [...made.matchAll(/new URL\(\s*['"`]\.{1,2}\/(\w+)\//g)].map(([, name]) => name)
    expect([...new Set(folders)].sort()).toEqual(['wasm', 'worklets'])
    for (const folder of folders) expect(text).toContain(`\`${folder}\``)
  })
})

// --- That a mistake is found ----------------------------------------------------------------

type Block = readonly [says: string, what: unknown]

/** A page with these blocks in it. What is no text is written as JSON. */
const page = (...blocks: readonly Block[]): string =>
  [
    '# A page',
    ...blocks.map(([says, what]) => {
      const text = typeof what === 'string' ? what : JSON.stringify(what, null, 2)
      return `\`\`\`${says}\n${text}\n\`\`\``
    }),
  ].join('\n\n')

const ONE_BAR = {
  title: 'One bar',
  tempo: 120,
  parts: { bass: { sound: 'sub-bass' } },
  sections: { A: { bars: 1, play: { bass: 'D2:4' } } },
  form: 'A',
}
/** Forty seconds. */
const TWENTY_BARS = {
  ...{ ...ONE_BAR, title: 'Twenty bars' },
  sections: { A: { bars: 20, play: { bass: 'D2:4' } } },
}
const RECORDED = {
  title: 'The break alone',
  tempo: 84,
  parts: { drums: { sound: 'Dusty break 84bpm' } },
  sections: { A: { bars: 4, play: { drums: { hold: true } } } },
  form: 'A',
}
const KNOCK = { title: 'A knock', layers: { knock: { kind: 'struck', material: 'wood' } } }
const BANK = { title: 'A small game', sounds: { door: { sound: 'door-close' } } }
/** A recording of the person in which somebody speaks. */
const LATE = '~/Sounds/Announcer/The last train is late.wav'
/** What a page does with the bank above, once it is baked. */
const PLAYED = [
  "import { createGameAudio } from '@kieranklaassen/live-mix/game'",
  "const base = '/game_audio/a-small-game/'",
  'const bank = await (await fetch(`${base}bank.json`)).json()',
  'const audio = createGameAudio({ bank, base })',
  'await audio.prepare()',
  "addEventListener('pointerdown', () => audio.wake())",
  "audio.play('door')",
].join('\n')
const BUTTON = [
  "const button = document.createElement('button')",
  "button.onclick = () => audio.play('gate')",
  'document.body.append(button)',
].join('\n')
const SFZ = '<region> sample=Glass C4.wav lokey=48 hikey=72 pitch_keycenter=60'
/** Two notes of one long recording of the person. */
const TWO_NOTES = [
  '<global> sample=../Old upright/Evening take.wav',
  '<region> offset=43218 end=127890 pitch_keycenter=C3 lokey=C2 hikey=C#3',
  '<region> offset=131418 end=216090 pitch_keycenter=D#3 lokey=D3 hikey=D#4',
].join('\n')

/** Two recordings of the person as an instrument, one of them put a little lower. */
const TWO_BOWLS = { name: 'two bowls', notes: ['Bowl 1', { sound: 'Bowl 2', tune: -0.1 }] }

describe('an example that does what it says', () => {
  it.each<[what: string, ...blocks: Block[]]>([
    ['a piece', ['json piece', ONE_BAR]],
    ['a piece with a recording of the person', ['json piece', RECORDED]],
    [
      'a file of the person by its place, measured and in a piece',
      ['json measure_audio', { of: '~/Sounds/Dusty drums/Dusty break 84bpm.wav' }],
      [
        'json piece',
        {
          ...RECORDED,
          parts: { drums: { sound: '~/Sounds/Dusty drums/Dusty break 84bpm.wav' } },
        },
      ],
    ],
    [
      'a piece with a loop that is fitted to it, and a row that comes again',
      [
        'json piece',
        {
          ...{ ...RECORDED, tempo: 90 },
          parts: { ...RECORDED.parts, ...ONE_BAR.parts },
          sections: { A: { bars: 4, play: { drums: { hold: true }, bass: 'D2:4 | A1:4' } } },
        },
      ],
    ],
    [
      'a piece with a kit, the rows of which come again',
      [
        'json piece',
        {
          ...ONE_BAR,
          parts: { drums: { sound: 'club-kit' } },
          sections: {
            A: { bars: 2, play: { drums: { steps: { kick: 'x... x...', snare: '.... x...' } } } },
          },
          mix: { loudness: -20 },
        },
      ],
    ],
    [
      'a change to what was made last, which is then the last itself',
      ['json piece', ONE_BAR],
      ['json change', { sections: { A: { play: { bass: 'D2:2 A1:2' } } } }],
      ['json make_music', { from: 'one-bar@2', change: { tempo: 100 } }],
    ],
    [
      'a piece that is too long to be played here, so it is only checked, as is a change to it',
      ['json piece', TWENTY_BARS],
      ['json change', { tempo: 100 }],
      ['json make_music', { from: 'twenty-bars@draft', check: true, change: { tempo: 90 } }],
    ],
    [
      'such a piece in a whole call',
      ['json make_music', { piece: TWENTY_BARS }],
      ['json make_music', { from: 'twenty-bars@draft', check: true, change: { tempo: 90 } }],
    ],
    ['a sound', ['json sound', KNOCK]],
    [
      'a change to a sound',
      ['json sound', KNOCK],
      ['json change', { layers: { knock: { material: 'metal' } } }],
    ],
    ['a bank', ['json bank', BANK]],
    [
      'a bank with a line of the person, and with a piece that was too long to be played here',
      ['json piece', TWENTY_BARS],
      [
        'json bank',
        { ...BANK, music: { calm: { piece: 'twenty-bars' } }, lines: { late: { file: LATE } } },
      ],
    ],
    [
      'a script for the bank before it',
      ['json bank', BANK],
      ['json script', [{ at: 0, play: 'door' }]],
    ],
    [
      'a rehearsal, a change to it, another script, what is baked of it, and the page that plays that',
      ['json rehearse_game_audio', { bank: BANK, script: [{ at: 0, play: 'door' }], seconds: 2 }],
      ['json change', { sounds: { door: { level: -3 } } }],
      ['json script', [{ at: 0, play: 'door', every: 2, until: 8 }]],
      ['json bake_game_audio', { from: 'a-small-game@2' }],
      ['js', PLAYED],
    ],
    [
      'a rehearsal that is too long to be played here, so it is only checked, as is a change to it',
      ['json rehearse_game_audio', { bank: BANK, script: [{ at: 60, play: 'door' }] }],
      ['json change', { sounds: { door: { level: -3 } } }],
    ],
    ['some lines of notes', ['notes', 'D4:1 F4:.5 A4:.5 C5:2\n[F4 A4 D5]:4 | r:1 G4:1 A4:2']],
    ['a call of a tool', ['json find_sounds', { text: 'dusty break', kind: 'loop', tempo: 84 }]],
    [
      'a call of the guide, whose pages name one another',
      ['json music_guide', { topic: 'sound-kinds' }],
      ['sh', 'live-mix music-guide topic=sound-kinds'],
    ],
    ['an instrument in a file', ['sfz', SFZ]],
    [
      'one that lies among the sounds of the person, and is played by its name from then on',
      ['sfz My instruments/Two notes.sfz', TWO_NOTES],
      ['json piece', { ...ONE_BAR, parts: { bass: { sound: 'Two notes' } } }],
    ],
    [
      'an instrument that is made of recordings, changed, and played by its name from then on',
      ['json make_instrument', TWO_BOWLS],
      ['json make_instrument', { from: 'two bowls', change: { notes: { G3: { level: -2 } } } }],
      ['json piece', { ...ONE_BAR, parts: { bass: { sound: 'two bowls' } } }],
    ],
    [
      'one that is made of a stretch, and of another that was made before it',
      ['json make_instrument', { name: 'evening piano', of: 'Evening take' }],
      ['json make_instrument', { from: 'evening piano@1', change: { notes: { 'F#3': null } } }],
      ['json piece', { ...ONE_BAR, parts: { bass: { sound: 'evening piano@2' } } }],
    ],
    ['what is typed', ['sh', 'live-mix --version\nlive-mix find-sounds text="rain on a roof"']],
    [
      'a call of a tool that is still to come',
      [`json ${STILL_TO_COME[0]}`, { folder: '~/Sounds' }],
    ],
    ['what a person types to install something', ['sh install', 'npm install something']],
  ])('is taken: %s', async (_, ...blocks) => {
    expect(await problemsIn(page(...blocks))).toEqual([])
  })

  it('is taken where it plays what the page before it has baked', async () => {
    const before = page(['json bake_game_audio', { bank: BANK }])
    expect(await problemsIn(page(['js', PLAYED]), before)).toEqual([])
    expect(await problemsIn(page(['js', PLAYED]))).toEqual([
      expect.stringContaining('there is no file /game_audio/a-small-game/bank.json') as string,
    ])
  })
})

describe('an example that does not', () => {
  it.each<[what: string, said: string, ...blocks: Block[]]>([
    [
      'a piece with a field that there is none of',
      'parts.bass.volume',
      ['json piece', { ...ONE_BAR, parts: { bass: { sound: 'sub-bass', volume: 3 } } }],
    ],
    [
      'a piece in which something has to be filled in',
      'tempo',
      ['json piece', { ...ONE_BAR, tempo: undefined }],
    ],
    [
      'a piece with a sound that the person has not, though there is one like it',
      'Dusty break 90bpm',
      ['json piece', { ...RECORDED, parts: { drums: { sound: 'Dusty break 90bpm' } } }],
    ],
    [
      'a piece in which a part is not heard',
      'silent_part: "keys"',
      [
        'json piece',
        {
          ...{ ...ONE_BAR, sections: { A: { bars: 1, play: { bass: 'D2:4', keys: 'D4:4' } } } },
          parts: { ...ONE_BAR.parts, keys: { sound: 'felt-piano', level: -40 } },
        },
      ],
    ],
    ['a change with nothing to change', 'made before', ['json change', { tempo: 100 }]],
    [
      'a change that comes to something wrong',
      'sections.A.play.bass',
      ['json piece', ONE_BAR],
      ['json change', { sections: { A: { play: { bass: 'H2:4' } } } }],
    ],
    [
      'a sound of a kind that there is none of',
      'layers.knock.kind',
      ['json sound', { ...KNOCK, layers: { knock: { kind: 'hit', material: 'wood' } } }],
    ],
    [
      'a bank with a field that there is none of',
      'sounds.door.volume',
      ['json bank', { ...BANK, sounds: { door: { sound: 'door-close', volume: 3 } } }],
    ],
    [
      'a bank with a sound that there is none of',
      'sounds.door.sound',
      ['json bank', { ...BANK, sounds: { door: { sound: 'door-shut-softly' } } }],
    ],
    [
      'a bank with a line that nobody recorded',
      'lines.late',
      ['json bank', { ...BANK, lines: { late: { file: '~/Sounds/Announcer/Never said.wav' } } }],
    ],
    [
      'a script that asks for what the bank has not',
      'script[0].play',
      ['json bank', BANK],
      ['json script', [{ at: 0, play: 'gate' }]],
    ],
    ['a script with no bank before it', 'no bank', ['json script', [{ at: 0, play: 'door' }]]],
    [
      'a rehearsal in which a line is covered',
      'covered_line',
      [
        'json rehearse_game_audio',
        {
          bank: {
            title: 'A loud night',
            ambience: { night: { beds: { crickets: { sound: 'crickets', level: 6 } } } },
            lines: { late: { file: LATE } },
          },
          script: [{ at: 0, ambience: 'night', say: 'late' }],
          seconds: 4,
        },
      ],
    ],
    [
      'the code of a page that asks for what the bank has not',
      'The bank has no sound called "gate".',
      ['json bake_game_audio', { bank: BANK }],
      ['js', PLAYED.replace("play('door')", "play('gate')")],
    ],
    [
      'the code of a page with a button for what the bank has not',
      'The bank has no sound called "gate".',
      ['json bake_game_audio', { bank: BANK }],
      ['js', PLAYED.replace("audio.play('door')", BUTTON)],
    ],
    [
      'the code of a page that looks for its files where they are not',
      'there is no file /sounds/a-small-game/bank.json',
      ['json bake_game_audio', { bank: BANK }],
      ['js', PLAYED.replace('game_audio', 'sounds')],
    ],
    [
      'the code of a page that takes the engine from somewhere else',
      'does not begin with',
      ['json bake_game_audio', { bank: BANK }],
      ['js', PLAYED.replace('live-mix/game', 'live-mix')],
    ],
    [
      'a line of notes with a note that there is none of',
      '"notes": line 2, bar 1: "H4"',
      ['notes', 'D4:4\nD4:2 H4:2'],
    ],
    [
      'a call with an argument that the tool does not take',
      'words',
      ['json find_sounds', { words: 'rain' }],
    ],
    [
      'a call for a page of the guide that there is none of',
      'topic',
      ['json music_guide', { topic: 'cooking' }],
    ],
    [
      'a search that finds nothing',
      'kind',
      ['json find_sounds', { text: 'cello', kind: 'recipe' }],
    ],
    ['a call of a tool that there is none of', 'json find_sound', ['json find_sound', {}]],
    ['what is not JSON', 'JSON', ['json piece', '{"title": "One bar",}']],
    [
      'an instrument that names no recording',
      'sample',
      ['sfz', '<region> lokey=48 hikey=72 pitch_keycenter=60'],
    ],
    [
      'an instrument with a setting that nothing here reads',
      'loudness is read by nothing here',
      ['sfz', `${SFZ} loudness=3`],
    ],
    [
      'an instrument that plays a recording which the person has not',
      'Evening takes.wav',
      ['sfz My instruments/Two notes.sfz', TWO_NOTES.replace('take.wav', 'takes.wav')],
    ],
    [
      'an instrument that is made of a recording which the person has not',
      'Bowl 9',
      ['json make_instrument', { name: 'two bowls', notes: ['Bowl 1', 'Bowl 9'] }],
    ],
    [
      'a change to an instrument that nobody made',
      'two bowls',
      ['json make_instrument', { from: 'two bowls', change: { notes: { G3: null } } }],
    ],
    ['a command that there is none of', 'find-sound', ['sh', 'live-mix find-sound text=rain']],
    ['a command of another program', 'npm install', ['sh', 'npm install something']],
    ['a block that does not say what it is', 'json', ['json', ONE_BAR]],
    ['a block that says nothing', 'what it is', ['', 'D4:4']],
  ])('is told of: %s', async (_, said, ...blocks) => {
    const problems = await problemsIn(page(...blocks))
    expect(problems).toEqual([expect.stringContaining(said)])
  })

  it('is told of with the line of the page that it begins on', async () => {
    const problems = await problemsIn(page(['json piece', ONE_BAR], ['notes', 'H4:4']))
    const line = page(['json piece', ONE_BAR], ['notes', 'H4:4']).split('\n').indexOf('```notes')
    expect(problems).toEqual([expect.stringMatching(new RegExp(`^line ${line + 1}\\b`))])
  })

  it('is told of where its block is never closed, and all behind it is in it', async () => {
    const problems = await problemsIn('# A page\n\n```json piece\n{}\n\nAnd so on.\n')
    expect(problems).toEqual([expect.stringMatching(/^line 3\b/)])
  })
})

describe('a name in passing', () => {
  it.each([
    ['a tool', 'Call `find_sounds` first, or type `live-mix find-sounds text=rain`.'],
    ['what comes with the package', 'Start from `door-close`, with `sub-bass` under it.'],
    ['a word that a tool takes', 'Ask for `one-shot`.'],
    ['a problem that a report tells of', 'What it calls `silent_part` is turned up.'],
    ['a page', 'It is in `make-music`.'],
    ['a tool of the server of Splice', 'Ask for it with `describe_a_sound`.'],
  ])('is taken where it is there: %s', async (_, text) => {
    expect(await problemsIn(text)).toEqual([])
  })

  it('is taken where an example of the page has it', async () => {
    const text = 'It is `one-bar@1`, and `pitch_keycenter` is the note it was played at.'
    expect(await problemsIn(`${page(['json piece', ONE_BAR], ['sfz', SFZ])}\n\n${text}`)).toEqual(
      [],
    )
  })

  it.each([
    ['a tool', 'Call `find_sound` first.', 'find_sound'],
    ['a tool in what is typed', 'Type `live-mix make_musik piece.json`.', 'make_musik'],
    ['a tool that is named without marks', 'Call find_sound first.', 'find_sound'],
    ['what would come with the package', 'Start from `door-shut-softly`.', 'door-shut-softly'],
  ])('is told of where it is not: %s', async (_, text, said) => {
    expect(await problemsIn(text)).toEqual([expect.stringContaining(said)])
  })
})

describe('the tools that texts name before they are there', () => {
  it('are none that is there by now', () => {
    const names = HEADLESS_TOOLS.map(({ name }) => name)
    expect(STILL_TO_COME.filter((name) => names.includes(name))).toEqual([])
  })
})
