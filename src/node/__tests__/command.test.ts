// What is typed after `live-mix`, and what comes of it: how a tool is found and
// its arguments are read, what goes to which stream, what the program exits
// with, and how a call and the server are ended. The tools are small ones of
// the test, and so is the host they stand on.

import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Readable, Writable } from 'node:stream'
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

import { hostOf } from '../../headless/__tests__/tools-support'
import { type HeadlessTool, refused, type ToolRun } from '../../headless/tools/tool'
import { version } from '../../../package.json'
import { command, type CommandOptions } from '../command'
import { type NodeHostOptions } from '../host'

// --- The tools ------------------------------------------------------------------------------------

/** Answers with what it was sent. */
const sayBack: HeadlessTool = {
  name: 'say_back',
  title: 'Say it back',
  description: 'Says back what it is sent.',
  input: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'What to say.' },
      tempo: { type: 'number', description: 'How fast.' },
      bars: { type: 'integer' },
      check: { type: 'boolean', description: 'Only looks at it.' },
      piece: { type: 'object', description: 'A whole piece.' },
      tags: { type: 'array', items: { type: 'string' } },
      turns: { type: 'array', items: { type: 'integer' } },
      scenes: { type: 'array', items: { type: 'object' } },
      sound: { anyOf: [{ type: 'string' }, { type: 'object' }] },
      limit: { type: ['number', 'null'] },
      form: { type: 'string', enum: ['wav', 'flac'] },
      other: {},
    },
    additionalProperties: false,
  },
  reach: 'read',
  run: (args) => Promise.resolve({ text: JSON.stringify(args) }),
}

/** Needs one argument, and refuses all that it is sent. */
const sayNo: HeadlessTool = {
  ...sayBack,
  name: 'say_no',
  title: 'Say no',
  input: { type: 'object', properties: { why: { type: 'string' } }, required: ['why'] },
  run: ({ why }) => Promise.resolve(refused(`No: ${why as string}.`)),
}

/** The same with other arguments: one text that it needs, a list of them, or one text and no need of it. */
const asking = (name: string, input: HeadlessTool['input']): HeadlessTool => ({
  ...{ ...sayBack, name },
  input: { type: 'object', ...input },
})
const ASKING = [
  asking('say_of', {
    properties: {
      ...{ of: { type: 'string' }, against: { type: 'string' } },
      picture: { type: 'boolean' },
    },
    required: ['of'],
  }),
  asking('say_all', {
    properties: { sounds: { type: 'array', items: { type: 'string' } }, title: { type: 'string' } },
    required: ['sounds'],
  }),
  asking('say_more', { properties: { topic: { type: 'string' } } }),
  asking('say_two', {
    properties: { link: { type: 'string' }, name: { type: 'string' } },
    required: ['link', 'name'],
  }),
]

/** A tool that does what a test says. */
const doing = (run: HeadlessTool['run']): HeadlessTool => ({ ...sayBack, name: 'do_it', run })

/** The call that a tool has going: what it was handed, and how it is brought to its end. */
interface Going extends ToolRun {
  readonly finish: (text: string) => void
}

/** A tool whose call goes on until the test ends it, and the call. */
function slow(): { tool: HeadlessTool; going: Promise<Going> } {
  let begun = (_: Going): void => undefined
  const going = new Promise<Going>((resolve) => (begun = resolve))
  const tool = doing(
    (_args, _host, run) =>
      new Promise((resolve, reject) => {
        run.signal?.addEventListener('abort', () => reject(run.signal?.reason as Error))
        begun({ ...run, finish: (text) => resolve({ text }) })
      }),
  )
  return { tool, going }
}

// --- The program ----------------------------------------------------------------------------------

/** A stream that keeps what it is given. */
function kept(its: object = {}) {
  let text = ''
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      text += chunk.toString()
      done()
    },
  })
  return Object.assign(stream, its, { text: () => text })
}

let folder: string

/** Starts the program as a shell does, on streams of the test. */
function start(args: readonly string[], over: CommandOptions = {}) {
  const stdout = kept()
  const stderr = kept()
  const signals = new EventEmitter()
  const hosts: NodeHostOptions[] = []
  const close = vi.fn(() => {
    // However long this takes, the next signal is the system's, and ends the program.
    expect(signals.eventNames()).toEqual([])
    return Promise.resolve()
  })
  const ended = command({
    ...{ args, stdin: Readable.from([]), stdout, stderr, signals, cwd: folder },
    ...{ tools: [sayBack, sayNo], instructions: 'Makes things that can be heard.' },
    host: (options) => {
      hosts.push(options)
      return Promise.resolve({ ...hostOf(), close })
    },
    ...over,
  })
  return { ended, stdout, stderr, signals, hosts, close }
}

/** Runs it to its end. */
async function run(args: readonly string[], over: CommandOptions = {}) {
  const { ended, stdout, stderr, ...more } = start(args, over)
  return { code: await ended, out: stdout.text(), err: stderr.text(), stdout, ...more }
}

/** What `say_back` was sent by a command. */
const sent = async (args: readonly string[], over?: CommandOptions): Promise<unknown> =>
  JSON.parse((await run(['say-back', ...args], over)).out)

/** What one of the tools that ask for a text was sent. */
const asked = async (args: readonly string[], over?: CommandOptions): Promise<unknown> =>
  JSON.parse((await run(args, { tools: ASKING, ...over })).out)

const PIECE = { title: 'Harbour at six', parts: { keys: { sound: 'felt-piano' } } }

const KICK_AND_SNARE = { of: 'kick.wav', against: 'a snare', picture: true }
const LINK = 'https://files.example/kick.wav?signature=b71d04'

beforeAll(async () => {
  folder = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-command-')))
  await writeFile(join(folder, 'harbour.json'), JSON.stringify(PIECE))
  await writeFile(join(folder, 'arguments.json'), JSON.stringify({ piece: PIECE, check: true }))
  await writeFile(join(folder, 'noted.json'), '{\n  // how fast\n  "tempo": 84\n}')
  await writeFile(join(folder, 'owl'), '\ufeff\n {"of": "owl at night"}')
  await writeFile(join(folder, 'kick.wav'), 'RIFF\u0024\u0000\u0000\u0000WAVEfmt ')
  await mkdir(join(folder, 'the "müsic" folder'))
  await writeFile(join(folder, 'the "müsic" folder', "it's one.json"), '\ufeff{"tempo": 1}')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

afterAll(() => rm(folder, { recursive: true }))

// --- Help -----------------------------------------------------------------------------------------

describe('help', () => {
  it.each([
    ...[[[]], [['help']], [['--help']], [['-h']], [['help', 'mcp']], [['mcp', '--help']]],
    // As whoever looks for the tools types it, and as a program that always sends an object.
    ...[[['tool']], [['tools']], [['tool', 'help']], [['help', 'tools']], [['mcp', 'help']]],
    ...[[['help', '{}']], [['tool', 'help', '{ }']], [['tools', '{}']], [['tool', '--help']]],
  ])('says what the program is, which tools it has and how to call one: %j', async (args) => {
    const { code, out, err, hosts } = await run(args)
    expect(code).toBe(0)
    expect(out).toContain('Makes things that can be heard.')
    expect(out).toMatch(/^ +say-back +Say it back$/m)
    expect(out).toMatch(/^ +say-no +Say no$/m)
    expect(out).toContain('name=value')
    expect(out).toContain('live-mix mcp')
    expect(out).toMatch(/^--out .* \.\/live-mix .* ~\/live-mix for mcp/m)
    expect(out).toMatch(/^--threads .* at once at most: one for each core/m)
    expect(err).toBe('')
    expect(hosts).toEqual([])
  })

  it.each([
    [['help', 'say-back']],
    [['help', 'say_back']],
    [['say-back', '--help']],
    [['--help', 'say-back']],
    [['say_back', 'tempo=84', '-h']],
    [['say-back', 'help']],
    [['say_back', 'help', '{}']],
    [['tool', 'help', 'say-back']],
  ])('says what one tool does and what each of its arguments is: %j', async (args) => {
    const { code, out, hosts } = await run(args)
    expect(code).toBe(0)
    expect(out).toContain('Says back what it is sent.')
    for (const name of Object.keys(sayBack.input.properties ?? {})) {
      expect(out).toMatch(new RegExp(`^ +${name}\\b`, 'm'))
    }
    expect(out).toContain('A whole piece.')
    expect(out).toMatch(/^ +check\b.*true or false/m)
    expect(out).toMatch(/^ +form\b.*"wav" or "flac"/m)
    expect(out).toMatch(/^ +sound\b.*a text or an object/m)
    expect(out).toMatch(/^ +limit\b.*a number or null/m)
    expect(out).toMatch(/^ +other\b.*anything/m)
    expect(out).not.toContain('undefined')
    expect(out).not.toContain('Say no')
    expect(hosts).toEqual([])
  })

  it('says which arguments a tool cannot do without', async () => {
    const no = await run(['help', 'say-no'])
    expect(no.out).toMatch(/^ +why\b.*needed/m)
    expect((await run(['help', 'say-back'])).out).not.toContain('needed')
  })

  it('says so of a tool that takes none, whatever number of words its name has', async () => {
    const bare = { ...sayNo, name: 'say_no_more', input: { type: 'object' } } as const
    const { out } = await run(['help', 'say-no-more'], { tools: [bare] })
    expect(out).toMatch(/^live-mix say-no-more: .*\nIt takes no arguments\.\n$/s)
  })

  it.each([[['--version']], [['say-back', '--version']]])(
    'names the version of the package, and does nothing else: %j',
    async (args) => {
      const { code, out, hosts } = await run(args)
      expect({ code, out, hosts }).toEqual({ code: 0, out: `${version}\n`, hosts: [] })
    },
  )
})

// --- Arguments ------------------------------------------------------------------------------------

describe('a call', () => {
  it('finds its tool by a name with dashes or with underscores, and gives its text alone', async () => {
    for (const name of ['say-back', 'say_back']) {
      const { code, out, err } = await run([name, '{"text":"a = b"}'])
      expect({ code, out, err }).toEqual({ code: 0, out: '{"text":"a = b"}\n', err: '' })
    }
  })

  it('needs no arguments', async () => {
    expect(await sent([])).toEqual({})
  })

  it('takes the word "tool" in front of the name, which says nothing more', async () => {
    const { code, out, err } = await run(['tool', 'say-back', 'tempo=84'])
    expect({ code, out, err }).toEqual({ code: 0, out: '{"tempo":84}\n', err: '' })
  })

  it('takes them from a file, wherever it is started', async () => {
    const all = { piece: PIECE, check: true }
    expect(await sent(['arguments.json'])).toEqual(all)
    expect(await sent(['../arguments.json'], { cwd: join(folder, 'elsewhere') })).toEqual(all)
    expect(await sent([join(folder, 'arguments.json')], { cwd: '/' })).toEqual(all)
    vi.stubEnv('HOME', folder)
    expect(await sent(['~/arguments.json'], { cwd: '/' })).toEqual(all)
  })

  it('takes a file by any name, and one that begins with the mark of its encoding', async () => {
    expect(await sent([`the "müsic" folder/it's one.json`])).toEqual({ tempo: 1 })
  })

  it('takes them from the standard input', async () => {
    const stdin = Readable.from([Buffer.from('{"text":"über'), Buffer.from('all"}')])
    expect(await sent(['-'], { stdin })).toEqual({ text: 'überall' })
  })

  it('takes them as a text with lines in it', async () => {
    expect(await sent(['\n  {\n  "tempo": 1\n}\n'])).toEqual({ tempo: 1 })
  })

  it.each<[string[], object]>([
    [['text=84'], { text: '84' }],
    [['text=a=b'], { text: 'a=b' }],
    [['text='], { text: '' }],
    [['text= two  words\nand a line'], { text: ' two  words\nand a line' }],
    [['text=true', 'tempo=84.5', 'bars=8'], { text: 'true', tempo: 84.5, bars: 8 }],
    [['tempo=1e3'], { tempo: 1000 }],
    [['tempo=-3'], { tempo: -3 }],
    [['check=true'], { check: true }],
    [['check=false'], { check: false }],
    [['check'], { check: true }],
    [['tempo=84', 'check'], { tempo: 84, check: true }],
    [['piece={"title":"A=B"}'], { piece: { title: 'A=B' } }],
    [['piece=harbour.json', 'check'], { piece: PIECE, check: true }],
    [['tags=["warm","dark"]'], { tags: ['warm', 'dark'] }],
    [['sound=felt-piano'], { sound: 'felt-piano' }],
    [['sound={"layers":[]}'], { sound: { layers: [] } }],
    [['sound=5'], { sound: '5' }],
    [['other=5'], { other: 5 }],
    [['other=five'], { other: 'five' }],
    [['other=[5]'], { other: [5] }],
    [['limit=5'], { limit: 5 }],
    [['form=wav'], { form: 'wav' }],
    [['limit=null', 'other=null'], { limit: null, other: null }],
    [['tags=warm'], { tags: ['warm'] }],
    [['tags=warm and dark'], { tags: ['warm and dark'] }],
    [['tags=84'], { tags: ['84'] }],
    [['turns=3'], { turns: [3] }],
    [['turns=[3,5]'], { turns: [3, 5] }],
  ])('reads each argument by what the tool takes: %j', async (args, read) => {
    expect(await sent(args)).toEqual(read)
  })

  it.each([
    [['tmepo=84'], /"tmepo" is not a known property. Was "tempo" meant\?/],
    [['Tempo=84'], /"Tempo" is not a known property. Was "tempo" meant\?/],
    [['tempo=Infinity'], /"tempo": expected number, got string/],
    [['tempo=fast'], /"tempo": expected number, got string/],
    [['tempo='], /"tempo": expected number, got string/],
    [['check=yes'], /"check": expected boolean, got string/],
    [['text=null'], /"text": expected string, got null/],
    [['tags=null'], /"tags": expected array, got null/],
    [['turns=three'], /"turns\[0\]": expected integer, got string/],
    [['[1,2]'], /its arguments are one JSON object, such as \{.+\}, and a list of 2 was sent/],
  ])('leaves it to the tool to say what is wrong with them: %j', async (args, said) => {
    const { code, out, err } = await run(['say-back', ...args])
    expect(code).toBe(1)
    expect(out).toMatch(said)
    expect(err).toBe('')
  })

  it.each<[string[], object]>([
    [['say-of', 'kick.wav'], { of: 'kick.wav' }],
    [['say-of', './made/soft kick.wav'], { of: './made/soft kick.wav' }],
    [['say-of', 'soft kick'], { of: 'soft kick' }],
    [['say-of', 'the "müsic" folder'], { of: 'the "müsic" folder' }],
    [['say-of', 'https://files.example/a.json'], { of: 'https://files.example/a.json' }],
    [['say-of', 'https://files.example/a?b=c'], { of: 'https://files.example/a?b=c' }],
    [['say-of', 'kick.wav', 'against=a snare', 'picture'], KICK_AND_SNARE],
    [['say-all', 'soft kick'], { sounds: ['soft kick'] }],
    [['say-more', 'movement'], { topic: 'movement' }],
    [['say-more', '84'], { topic: '84' }],
  ])('takes a word in front for what the tool asks about: %j', async (args, read) => {
    expect(await asked(args)).toEqual(read)
  })

  it('takes it for all the arguments where it is JSON, or the file of one', async () => {
    const all = { of: 'owl at night' }
    expect(await asked(['say-of', '{"of":"owl at night"}'])).toEqual(all)
    expect(await asked(['say-of', 'owl'])).toEqual(all)
    expect(await asked(['say-of', 'of=owl'])).toEqual({ of: 'owl' })
    const stdin = Readable.from(['{"of":"owl at night"}'])
    expect(await asked(['say-of', '-'], { stdin })).toEqual(all)
    // A flag stays one.
    const flag = await run(['say-of', 'picture'], { tools: ASKING })
    expect(flag.out).toMatch(/"of" is required/)
  })

  it('exits with 1 when the tool says that it did not do it, and gives its words all the same', async () => {
    const { code, out } = await run(['say-no', 'why=not now'])
    expect({ code, out }).toEqual({ code: 1, out: 'No: not now.\n' })
  })

  it('does not print a picture', async () => {
    const pictures = [Uint8Array.of(137, 80, 78, 71)]
    const tool = doing(() => Promise.resolve({ text: 'picture: /made/one.png', pictures }))
    const { out } = await run(['do-it'], { tools: [tool] })
    expect(out).toBe('picture: /made/one.png\n')
  })
})

describe('a command that cannot be read', () => {
  it.each<[string[], RegExp]>([
    [['say-bakc'], /"say-bakc".*"say-back"/],
    [['help', 'say-bakc'], /"say-bakc".*"say-back"/],
    [['hlep'], /"hlep".*"help"/],
    [['xyzzy'], /"xyzzy".*live-mix help/],
    [['say-back', 'nowhere.json'], /nowhere\.json/],
    [['say-back', 'chekc'], /chekc.*"check"/],
    [['say-back', 'arguments.json', 'check'], /arguments\.json/],
    [['say-back', 'piece=nowhere.json'], /"piece" is an object.*nowhere\.json/],
    [['say-back', 'piece=the "müsic" folder'], /müsic" folder" cannot be read.*EISDIR/],
    [['say-back', 'the "müsic" folder'], /müsic" folder" cannot be read: it is a folder/],
    [['say-back', ''], /What was given is empty\. The arguments are one JSON object/],
    [['say-back', 'piece= '], /What was given for "piece" is empty\. "piece" is an object as JSON/],
    [['say-back', 'kick.wav'], /kick\.wav" is no JSON: it begins with neither \{ nor \[\./],
    [['say-back', 'piece=kick.wav'], /kick\.wav" is no JSON: it begins with neither \{ nor \[\./],
    [['say-back', 'tags=warm,dark'], /"tags".*list/],
    [['say-back', 'tags=nowhere.json'], /"tags" is a list.*nowhere\.json/],
    [['say-back', 'scenes=one'], /"scenes" is a list.*one/],
    [['say-back', 'noted.json'], /"\/.*\/noted\.json" is no JSON.*line 2.*no comments/],
    [['say-back', 'piece=noted.json'], /"\/.*\/noted\.json" is no JSON.*line 2.*no comments/],
    [['say-back', '{text:hello}'], /JSON.*single quotes/],
    [['say-back', 'piece={title:hello}'], /"piece".*JSON.*single quotes/],
    [['say-back', '{"text":"Lets', 'go"}'], /stands alone.*single quotes.*apostrophe.*file/],
    [['say-back', 'tempo=1', 'tempo=2'], /"tempo".*twice/],
    [['say-back', '--check'], /no option "--check".*without dashes/],
    [['say-back', '-c'], /no option "-c".*without dashes/],
    [['say-back', '--out'], /--out/],
    [['say-back', '--out='], /--out/],
    [['say-back', '--out', '--help'], /--out/],
    [['say-back', '--threads'], /--threads needs a whole number from 1 to 999 .* --threads 4\./],
    [['say-back', '--threads='], /--threads needs/],
    [['say-back', '--threads', '--help'], /--threads needs.* not "--help"/],
    [['say-back', '--threads=0'], /--threads needs.* not "0"/],
    [['say-back', '--threads', '1.5'], /--threads needs.* not "1\.5"/],
    [['mcp', '--threads', 'two'], /--threads needs.* not "two"/],
    [['mcp', '--threads', '1000'], /--threads needs.* not "1000"/],
    [['say-back', '--threads4'], /no option "--threads4"/],
    [['mcp', 'say-back'], /mcp.*say-back/],
  ])('is told in a sentence, and exits with 2: %j', async (args, said) => {
    const { code, out, err, hosts } = await run(args)
    expect(err.replaceAll('\n', ' ')).toMatch(said)
    expect(err).toMatch(/^live-mix: .*[.?]\n$/s)
    // Nothing of what is in a file that is no text.
    expect(err).not.toContain('RIFF')
    expect({ code, out, hosts }).toEqual({ code: 2, out: '', hosts: [] })
  })

  it.each(['list', 'commands', '?', 'serve', 'call', '[]', ''])(
    'is told with all the tools where no tool has a name like it: %j',
    async (word) => {
      const { code, out, err } = await run([word, 'say-back'])
      const [said, ...more] = err.split('\n')
      expect(said).toBe(
        `live-mix: There is no tool ${JSON.stringify(word)}. A command is live-mix <tool> <arguments>, and these are the tools:`,
      )
      expect(more).toEqual([
        '  say-back   Say it back',
        '  say-no     Say no',
        '"live-mix help" says how a tool is called, and "live-mix help <tool>" what it takes.',
        '',
      ])
      expect({ code, out }).toEqual({ code: 2, out: '' })
    },
  )

  it('names the option that is nearest to one there is not', async () => {
    const said = async (word: string) => (await run(['say-back', word])).err
    expect(await said('--outt')).toMatch(/no option "--outt"\. Was "--out" meant\?/)
    expect(await said('--thread=2')).toMatch(/no option "--thread=2"\. Was "--threads" meant\?/)
    expect(await said('-help')).toMatch(/no option "-help"\. Was "--help" meant\?/)
    expect(await said('--list')).toMatch(/no option "--list"\. The options are --out, --threads/)
    expect((await run(['version'])).err).toMatch(/no tool "version"\. Was "--version" meant\?/)
  })

  it.each([
    ['', /^live-mix: Nothing came over the standard input\./],
    ['\n', /^live-mix: Nothing came over the standard input\./],
    ['{"tempo": 84,}', /^live-mix: What came over the standard input is no JSON.* no comma/],
  ])('is one that sends what nobody can read: %j', async (text, said) => {
    const { code, out, err } = await run(['say-back', '-'], { stdin: Readable.from([text]) })
    expect(err).toMatch(said)
    expect({ code, out }).toEqual({ code: 2, out: '' })
  })

  it('is one that names a file too large for a text, such as a long recording', async () => {
    // What Node says of a file of more than half a gigabyte.
    const large = Object.assign(new Error('Cannot create a string longer than 0x1fffffe8'), {
      code: 'ERR_STRING_TOO_LONG',
    })
    const decode = vi.spyOn(TextDecoder.prototype, 'decode')
    onTestFinished(() => decode.mockRestore())
    decode.mockImplementationOnce(() => {
      throw large
    })
    const { code, err } = await run(['say-back', 'piece=harbour.json'])
    expect(err).toMatch(/harbour\.json" cannot be read.*ERR_STRING_TOO_LONG.*JSON/)
    expect(code).toBe(2)
  })

  it.each([
    [['say-of', 'nowhere.json'], /one JSON object.*nowhere\.json/],
    [['say-of', 'kick.wav', 'of=snare'], /"of".*twice/],
    [['say-of', 'kick.wav', 'pictrue'], /"pictrue" is no argument.*"picture"/],
    [['say-of', 'picture', 'kick.wav'], /"kick\.wav" is no argument/],
    [['say-two', 'soft kick'], /one JSON object.*soft kick/],
  ])('is one where the word in front cannot be all of it: %j', async (args, said) => {
    const { code, err } = await run(args, { tools: ASKING })
    expect(err).toMatch(said)
    expect(code).toBe(2)
  })

  it.each([
    [['say-two', LINK]],
    [['say-back', LINK]],
    [['say-back', `piece=${LINK}`]],
    [['say-back', 'check', LINK]],
    [['say-back', `${LINK}${'0'.repeat(400)}`]],
  ])('names a link without what stands behind its question mark: %j', async (args) => {
    const { code, err } = await run(args, { tools: [sayBack, ...ASKING] })
    expect(err).toContain('"https://files.example/kick.wav?..."')
    expect(err).not.toMatch(/signature|b71d04/)
    expect(code).toBe(2)
  })

  it.each([
    ['s3://sounds/kick.wav?signature=b71d04', '"s3://sounds/kick.wav?..."'],
    ['ftp://me:b71d04@files.example/kick.wav', '"ftp://...@files.example/kick.wav"'],
  ])('names a link of any kind without what can open it: %j', async (link, said) => {
    for (const word of [link, `piece=${link}`]) {
      const { code, err } = await run(['say-back', word])
      expect(err).toContain(`There is no file at ${said}.`)
      expect(err).not.toContain('b71d04')
      expect(code).toBe(2)
    }
  })

  it('is told from a fault of the program itself', async () => {
    const fault = new Error('This is not the fault of who typed it.')
    const { ended, stderr } = start(['say-back'], { host: () => Promise.reject(fault) })
    await expect(ended).rejects.toBe(fault)
    expect(stderr.text()).toBe('')
  })

  it('says where a file was looked for', async () => {
    const { err } = await run(['say-back', 'piece=harbour.json'], { cwd: '/' })
    expect(err).toContain('"/harbour.json"')
  })
})

// --- The host -------------------------------------------------------------------------------------

describe('what is made', () => {
  it('is kept beside where the program was started, is waited for, and is let go of at the end', async () => {
    const pool = { threads: 1 }
    const { hosts, close } = await run(['say-back'], { pool })
    expect(hosts).toEqual([
      { out: join(folder, 'live-mix'), waitMs: Infinity, cwd: folder, pool: { threads: 1 } },
    ])
    expect(close).toHaveBeenCalledOnce()
  })

  it('is kept where --out says, in front of the tool or behind it', async () => {
    const out = async (...args: string[]) => (await run(args)).hosts[0].out
    expect(await out('--out', 'made', 'say-back')).toBe(join(folder, 'made'))
    expect(await out('say-back', '--out', '/tmp/made', 'check')).toBe('/tmp/made')
    expect(await out('say-back', 'check', '--out=../a = b')).toBe(join(folder, '../a = b'))
    vi.stubEnv('HOME', '/home/nobody')
    expect(await out('say-back', '--out=~/made')).toBe('/home/nobody/made')
  })
})

describe('the threads', () => {
  it('are no more at once than --threads says, in front of the tool or behind it', async () => {
    const pool = async (args: string[], over?: CommandOptions) =>
      (await run(args, over)).hosts[0].pool
    expect(await pool(['--threads', '2', 'say-back'])).toEqual({ threads: 2 })
    expect(await pool(['say-back', '--threads=12', 'check'])).toEqual({ threads: 12 })
    expect(await pool(['say-back', '--threads=999'])).toEqual({ threads: 999 })
    // The server has them too, and what is set of them otherwise stays.
    const set = { pool: { threads: 8, idleMs: 5 } }
    expect(await pool(['mcp', '--threads', '1'], set)).toEqual({ threads: 1, idleMs: 5 })
    expect(await pool(['say-back'], set)).toEqual(set.pool)
  })
})

// --- How far it is --------------------------------------------------------------------------------

describe('how far a call is', () => {
  it('stands on one line of a terminal, which is gone before the answer comes', async () => {
    const { tool, going } = slow()
    const stderr = kept({ isTTY: true, columns: 24 })
    const stdout = kept()
    const { ended } = start(['do-it'], { tools: [tool], stderr, stdout })
    const { onProgress, finish } = await going
    onProgress?.(0.25, '1 of 4 parts')
    onProgress?.(0.259, '1 of 4 parts')
    onProgress?.(0.5, 'two of the four parts are made')
    expect(stderr.text()).toBe('\r25%  1 of 4 parts\x1b[K\r50%  two of the four pa\x1b[K')
    finish('done')
    expect(await ended).toBe(0)
    expect(stderr.text().slice(-9)).toBe('pa\x1b[K\r\x1b[K')
    expect(stdout.text()).toBe('done\n')
  })

  it('fits a window that was made narrower meanwhile', async () => {
    const stderr = kept({ isTTY: true, columns: 80 })
    const tool = doing((_args, _host, { onProgress }) => {
      onProgress?.(0.25, '1 of 4 parts')
      Object.assign(stderr, { columns: 12 })
      onProgress?.(0.5, '2 of 4 parts')
      return Promise.resolve({ text: 'done' })
    })
    await run(['do-it'], { tools: [tool], stderr })
    expect(stderr.text()).toBe('\r25%  1 of 4 parts\x1b[K\r50%  2 of 4\x1b[K\r\x1b[K')
  })

  it.each([{}, { columns: 0 }])(
    'is cut to the usual width where %j is all that a terminal says',
    async (its) => {
      const tool = doing((_args, _host, { onProgress }) => {
        onProgress?.(0.5, 'x'.repeat(100))
        return Promise.resolve({ text: 'done' })
      })
      const stderr = kept({ isTTY: true, ...its })
      await run(['do-it'], { tools: [tool], stderr })
      expect(stderr.text()).toBe(`\r50%  ${'x'.repeat(74)}\x1b[K\r\x1b[K`)
    },
  )

  it('is said in a line every five seconds at most where nobody looks on', async () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    const { tool, going } = slow()
    const { ended, stderr } = start(['do-it'], { tools: [tool] })
    const { onProgress, finish } = await going
    for (let second = 0; second <= 11; second += 1) {
      onProgress?.(second / 20, `${second} s`)
      vi.advanceTimersByTime(1000)
    }
    finish('done')
    await ended
    expect(stderr.text()).toBe('0%  0 s\n25%  5 s\n50%  10 s\n')
  })

  it('is said of what came sooner once it is time, and of nothing more when the call is over', async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
    const { tool, going } = slow()
    const { ended, stderr } = start(['do-it'], { tools: [tool] })
    const { onProgress, finish } = await going
    onProgress?.(0, '0 of 2 made')
    onProgress?.(0.02, '1 of 2 made')
    onProgress?.(0.02, '1 of 2 made, now the long one')
    vi.advanceTimersByTime(60_000)
    const said = '0%  0 of 2 made\n2%  1 of 2 made, now the long one\n'
    expect(stderr.text()).toBe(said)
    onProgress?.(1, 'both are made')
    onProgress?.(1, 'measuring')
    finish('done')
    await ended
    vi.advanceTimersByTime(60_000)
    expect(stderr.text()).toBe(`${said}100%  both are made\n`)
  })

  it('begins with what was sent, where that is kept before it is made', async () => {
    const tool = doing((_args, _host, { onKept }) => {
      onKept?.('rain@draft')
      return Promise.resolve({ text: 'done' })
    })
    const { out, err } = await run(['do-it'], { tools: [tool] })
    expect([out, err]).toEqual(['done\n', '0%  what was sent is kept as rain@draft\n'])
  })

  it('says once in a log what every line of a call goes on with', async () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    const { tool, going } = slow()
    const { ended, stderr } = start(['do-it'], { tools: [tool] })
    const { onProgress, finish } = await going
    const lines = [
      '1 of 2. It rubs. Write A3',
      '2 of 2. It rubs. Write A3',
      'mixing',
      'done. It rubs',
    ]
    for (const [n, line] of lines.entries()) {
      onProgress?.(n / 4, line)
      vi.advanceTimersByTime(5000)
    }
    finish('done')
    await ended
    expect(stderr.text()).toBe(
      '0%  1 of 2. It rubs. Write A3\n25%  2 of 2\n50%  mixing\n75%  done. It rubs\n',
    )
  })

  it('goes by what was said, and not by what came too soon to be', async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
    const { tool, going } = slow()
    const { ended, stderr } = start(['do-it'], { tools: [tool] })
    const { onProgress, finish } = await going
    onProgress?.(0, '1 of 3. It rubs. Write A3')
    onProgress?.(0.3, '2 of 3. Nothing rubs')
    onProgress?.(0.6, '3 of 3. It rubs. Write A3')
    vi.advanceTimersByTime(5000)
    finish('done')
    await ended
    expect(stderr.text()).toBe('0%  1 of 3. It rubs. Write A3\n60%  3 of 3\n')
  })

  it('is not said any more once the call is over', async () => {
    const { tool, going } = slow()
    const stderr = kept({ isTTY: true })
    const { ended, signals } = start(['do-it'], { tools: [tool], stderr })
    const { onProgress } = await going
    signals.emit('SIGINT')
    await ended
    onProgress?.(0.5, 'still at it')
    expect(stderr.text()).toBe('')
  })
})

// --- The end --------------------------------------------------------------------------------------

describe('Ctrl-C, being told to end, and a terminal that is closed', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ])('ends the call at %s, says nothing more and exits with %i', async (name, code) => {
    const { tool, going } = slow()
    const { ended, stdout, stderr, signals, close } = start(['do-it'], { tools: [tool] })
    const { signal } = await going
    expect(signal?.aborted).toBe(false)
    signals.emit(name)
    expect(signal?.aborted).toBe(true)
    // The next one is the system's, also where what is running takes long to end.
    expect(signals.listenerCount(name)).toBe(0)
    expect(await ended).toBe(code)
    expect([stdout.text(), stderr.text()]).toEqual(['', ''])
    expect(close).toHaveBeenCalledOnce()
    // The help says what it means.
    expect((await run(['help'])).out).toContain(`with ${code} when`)
  })

  it('does not wait for a tool that does not listen', async () => {
    const deaf = doing(() => new Promise(() => undefined))
    const { ended, signals, close } = start(['do-it'], { tools: [deaf] })
    await vi.waitFor(() => expect(signals.listenerCount('SIGINT')).toBe(1))
    signals.emit('SIGINT')
    expect(await ended).toBe(130)
    expect(close).toHaveBeenCalledOnce()
  })
})

describe('a reader that has had enough', () => {
  const gone = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' })
  const halfway = doing((_args, _host, { onProgress }) => {
    onProgress?.(0.5, 'half of it')
    return Promise.resolve({ text: 'done' })
  })

  it.each([
    ['help', 'stdout', 0],
    ['do-it', 'stdout', 0],
    ['do-it', 'stderr', 0],
    ['od-it', 'stderr', 2],
  ])('is no fault: %s, %s', async (name, which, code) => {
    const stream = new Writable({ write: (_chunk, _encoding, done) => done(gone) })
    expect(await start([name], { tools: [halfway], [which]: stream }).ended).toBe(code)
    await vi.waitFor(() => expect(stream.destroyed).toBe(true))
  })

  it('goes on where nobody can be told any more how far it is', async () => {
    const closed = Object.assign(new Error('write EIO'), { code: 'EIO' })
    const stderr = new Writable({ write: (_chunk, _encoding, done) => done(closed) })
    const { ended, stdout } = start(['do-it'], { tools: [halfway], stderr })
    expect(await ended).toBe(0)
    await vi.waitFor(() => expect(stderr.destroyed).toBe(true))
    expect(stdout.text()).toBe('done\n')
  })

  it('is told from every other error', async () => {
    const { stdout } = await run(['help'])
    const full = new Error('ENOSPC: no space left on device, write')
    expect(() => stdout.emit('error', full)).toThrow(full)
  })
})

// --- The server -----------------------------------------------------------------------------------

interface Answered {
  readonly id: number
  readonly result: { readonly tools: readonly HeadlessTool[]; readonly content: unknown }
}

describe('live-mix mcp', () => {
  const lines = (...messages: object[]): string =>
    messages.map((message) => `${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`).join('')
  const answers = (text: string): Answered[] =>
    text
      .split('\n')
      .slice(0, -1)
      .map((line) => JSON.parse(line) as Answered)
  const begin = {
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-11-25', capabilities: {} },
  }

  it('serves the same tools over the standard streams, until its client leaves', async () => {
    vi.stubEnv('HOME', '/home/nobody')
    const stdin = new PassThrough()
    const { ended, stdout, hosts, close } = start(['mcp'], { stdin, pool: { threads: 2 } })
    stdin.write(lines(begin, { id: 2, method: 'tools/list' }))
    const params = { name: 'say_back', arguments: { tempo: 84 } }
    stdin.write(lines({ id: 3, method: 'tools/call', params }))
    await vi.waitFor(() => expect(answers(stdout.text())).toHaveLength(3))
    const [begun, listed, said] = answers(stdout.text()).map(({ result }) => result)
    expect(begun).toMatchObject({
      serverInfo: { name: 'live-mix', version },
      instructions: 'Makes things that can be heard.',
    })
    expect(listed.tools.map(({ name }) => name)).toEqual(['say_back', 'say_no'])
    expect(said.content).toEqual([{ type: 'text', text: '{"tempo":84}' }])
    expect(close).not.toHaveBeenCalled()
    stdin.end()
    expect(await ended).toBe(0)
    expect(close).toHaveBeenCalledOnce()
    // The wait of a call is left as it is: a client gives up on one after a while.
    expect(hosts).toEqual([{ out: '/home/nobody/live-mix', cwd: folder, pool: { threads: 2 } }])
  })

  it('keeps its log out of what it says to the client', async () => {
    const stdin = Readable.from([Buffer.from('This is no message.\n')])
    const { out, err } = await run(['mcp'], { stdin })
    expect(answers(out)).toMatchObject([{ error: { code: -32700 } }])
    expect(err).toMatch(/^live-mix: .*JSON.*\n$/)
  })

  it('keeps what is made where --out says', async () => {
    const { hosts } = await run(['mcp', '--out', 'made'])
    expect(hosts[0].out).toBe(join(folder, 'made'))
  })

  it.each(['SIGTERM', 'SIGINT', 'SIGHUP'])('ends what runs and then itself at %s', async (name) => {
    const { tool, going } = slow()
    const stdin = new PassThrough()
    const { ended, stdout, signals, close } = start(['mcp'], { stdin, tools: [tool] })
    stdin.write(lines(begin, { id: 2, method: 'tools/call', params: { name: 'do_it' } }))
    const { signal } = await going
    signals.emit(name)
    // The next one is the system's, also where the client does not read what is still to be told.
    expect(signals.listenerCount(name)).toBe(0)
    expect(await ended).toBe(0)
    expect(stdin.destroyed).toBe(true)
    expect(signal?.aborted).toBe(true)
    expect(answers(stdout.text()).map(({ id }) => id)).toEqual([1])
    expect(close).toHaveBeenCalledOnce()
  })
})
