// The tool that measures recordings a person names: what is kept of them and
// what is not, how one is added to, taken out of, listed and forgotten, and what
// becomes of a call that names a folder or something which cannot be measured,
// or takes long.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { dying, noise, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { inline, type Workers } from '../jobs'
import { type Report, type WholeReport } from '../report'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { makeProfile } from '../tools/make-profile'
import { Making } from '../tools/making'
import { measureAudio } from '../tools/measure-audio'
import { whileMeasured } from '../tools/profiles'
import { memoryRecords, type Records } from '../tools/records'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { filed, hostOf, libraryOf } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 30_000 })

const NAME = 'quiet piano records'

/** A recording in two channels, another one for each number, soft in its first half. */
function played(number: number, seconds = 4): PlanarAudio {
  const low = tone(seconds, 100, [[1, 0.1]])
  const side = (seed: number): Float32Array => {
    const rest = noise(seconds, 0.2, seed)
    return low.map((value, i) => value + (i < low.length / 2 ? 0.2 : 1) * rest[i])
  }
  return { channels: [side(2 * number), side(2 * number + 1)], sampleRate: RATE }
}
const alone = (channel: Float32Array): PlanarAudio => ({ channels: [channel], sampleRate: RATE })

const FOLDER = '/Users/somebody/Music/Evening takes'
const [SNOW, THAW] = [`${FOLDER}/First snow.wav`, `${FOLDER}/Slow thaw.wav`]
const [ICE, HUSH, KNOCK] = ['./Ice.wav', './Hush.wav', './Knock.wav']
const FILES: Readonly<Record<string, PlanarAudio>> = {
  ...{ [SNOW]: played(1), [THAW]: played(2), [ICE]: played(3) },
  [HUSH]: alone(new Float32Array(4 * RATE)),
  [KNOCK]: alone(shaped(noise(0.3, 0.5, 9), dying(0.3))),
}

/** The jobs that were done, by name, and the files that were opened, since the test began. */
let jobs: string[]
let opened: string[]
let records: Records
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

function withFiles(files: Readonly<Record<string, PlanarAudio>>): Partial<ToolHost> {
  const at = (place: string): Promise<PlanarAudio> =>
    Object.hasOwn(files, place)
      ? Promise.resolve(files[place])
      : Promise.reject(new Error(`There is no file at "${place}".`))
  return {
    hearFile: async (place) => filed(place, await at(place)).found,
    openFile: (place) => {
      opened.push(place)
      return at(place)
    },
  }
}

beforeEach(() => {
  jobs = []
  opened = []
  records = memoryRecords()
  host = hostOf({ workers: counting, records, ...withFiles(FILES) })
})

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeProfile, args, host, run)

/** The answer of a call that did what was asked. */
async function done(args: JsonObject): Promise<string> {
  const { text, failed } = await call(args)
  expect(failed, text).toBeUndefined()
  return text
}

/** The answer of a call that did not. */
async function refusal(args: JsonObject): Promise<string> {
  const { text, failed } = await call(args)
  expect(failed, text).toBe(true)
  return text
}

/** What one recording is kept as. */
const track = (over: JsonObject = {}): JsonObject => ({
  ...{ loudness: -16, range: 5, width: -14, overLoudness: 14 },
  ...{ balance: [0, 2, 0, 0, 0, -3, -6], seconds: 200, ...over },
})
const keep = (name: string, ...tracks: readonly JsonObject[]): Promise<void> =>
  records.keep('profiles', name, { format: 1, title: name, tracks: [...tracks] })
const names = async (): Promise<string[]> => (await records.all('profiles')).map(({ name }) => name)
const tracksOf = async (name: string): Promise<JsonObject[]> =>
  ((await records.get('profiles', name))?.tracks ?? []) as JsonObject[]

/** What measure_audio says of a sound as a whole. */
async function wholeOf(of: string): Promise<WholeReport> {
  const { data } = await callTool(measureAudio, { of }, host)
  return (data as unknown as { report: Report }).report.whole
}
const rowOf = ({ loudness, peak, range, width, balance, seconds }: WholeReport): JsonObject => ({
  ...{ loudness, range, width, balance: [...balance], seconds },
  overLoudness: Number(((peak ?? NaN) - (loudness ?? NaN)).toFixed(1)),
})

/** Keeps a piece that was made here as harbour-at-six@1, and tells what its report has of the whole of it. */
async function keepPiece(): Promise<WholeReport> {
  const { report, ...work } = workOf('Harbour at six')
  const its = {
    ...{ ...report.whole, loudness: -14, range: 6, width: -9, peak: -1 },
    balance: [1, 2, 3, 4, 5, 6, 7],
  }
  await host.works.keep({ ...work, report: { ...report, whole: its } }, [played(5)])
  return its
}

// --- What it is learned from -------------------------------------------------------------------

it('names in its description each figure that it keeps of a recording', async () => {
  const words = {
    ...{ loudness: 'loudness', range: 'range', width: 'width', overLoudness: 'density' },
    ...{ balance: 'balance', seconds: 'length' },
  }
  await done({ name: NAME, of: [SNOW] })
  const [row] = await tracksOf(NAME)
  expect(Object.keys(row).sort()).toEqual(Object.keys(words).sort())
  const [said] = makeProfile.description.split('. ')
  for (const word of ['of each', ...Object.values(words)]) expect(said).toContain(word)
})

it('does what its description shows, one call after another', async () => {
  const [one, two, three] = ['~/Music/one.wav', '~/Music/two.wav', '~/Music/three.wav']
  host = { ...host, ...withFiles({ [one]: FILES[SNOW], [two]: FILES[THAW], [three]: FILES[ICE] }) }
  const shown = makeProfile.description.match(/\{.*?\}/g)?.map((each) => JSON.parse(each) as object)
  expect(shown).toHaveLength(5)
  const [make, add, takeOut, forget, list] = shown as JsonObject[]
  await done(make)
  await done(add)
  expect(await done(list)).toContain('"quiet piano records", 3 recordings: ')
  await done(takeOut)
  expect(await done(list)).toContain('"quiet piano records", 2 recordings: ')
  await done(forget)
  expect(await names()).toEqual([])
})

// --- What is kept ------------------------------------------------------------------------------

describe('a profile', () => {
  it('is what recordings measure, and holds nothing that says whose they are', async () => {
    const text = await done({ name: NAME, of: [SNOW, THAW] })
    const kept = await records.all('profiles')
    const rows = [rowOf(await wholeOf(SNOW)), rowOf(await wholeOf(THAW))]
    expect(kept).toEqual([{ name: NAME, record: { format: 1, title: NAME, tracks: rows } }])
    for (const figure of Object.values(rows[0]).flat()) expect(figure).toEqual(expect.any(Number))
    expect(JSON.stringify(kept)).not.toMatch(/snow|thaw|evening|takes|somebody|music|wav|20\d\d/i)
    // They are told to whoever asked, who can see that these were read.
    expect(text).toContain(`"${NAME}"`)
    for (const [place, title] of [
      [SNOW, 'First snow'],
      [THAW, 'Slow thaw'],
    ]) {
      expect(text).toContain(`\n- ${place} ("${title}")\n`)
    }
    expect(text).toContain(`{"profile":"${NAME}"} in make_music `)
    expect(text).toContain('is kept: what 2 recordings measure, and not whose they are.\n')
    expect(text).toContain(`{"name":"${NAME}","add":true,"of":["…"]} adds some.`)
    expect(await done({ name: 'one alone', of: [SNOW] })).toContain(
      '"one alone" is kept: what one recording measures, and not whose it is.\n',
    )
  })

  it('takes a sound of the library as well, and what was made here by the report it has', async () => {
    const library = libraryOf({ '/music': [filed('Loops/Rain.wav', played(4))] })
    host = { ...host, library }
    const its = await keepPiece()
    const text = await done({ name: NAME, of: ['rain', 'Harbour at six'] })
    expect(text).toMatch(/\n- lib:\w+ \("Rain"\)\n- harbour-at-six@1 \("Harbour at six"\)\n/)
    expect(jobs).toEqual(['measure'])
    expect(await tracksOf(NAME)).toEqual([rowOf(await wholeOf('rain')), rowOf(its)])
  })

  it('has null for what a recording has not, and says so', async () => {
    const ofOne = (seconds: number): PlanarAudio => alone(played(1, seconds).channels[0])
    const files = { './One channel.wav': ofOne(4), './One second.wav': ofOne(1) }
    host = { ...host, ...withFiles(files) }
    const text = await done({ name: NAME, of: Object.keys(files) })
    expect(text).toContain('\n- ./One channel.wav ("One channel"), which has no sides\n')
    expect(text).toContain('\n- ./One second.wav ("One second"), which has no range or sides\n')
    expect(await tracksOf(NAME)).toEqual([
      expect.objectContaining({ width: null, range: expect.any(Number) as unknown }),
      expect.objectContaining({ width: null, range: null }),
    ])
    expect(text).not.toMatch(/NaN|null|Infinity|sides [-\d]/)
  })

  it('is measured of the first two channels, where a recording has more', async () => {
    const [left, right] = played(1).channels
    const more = { channels: [left, right, noise(4, 0.9, 7)], sampleRate: RATE }
    host = { ...host, ...withFiles({ './Room.wav': more, './Two.wav': played(1) }) }
    await done({ name: 'more', of: ['./Room.wav'] })
    await done({ name: 'two', of: ['./Two.wav'] })
    expect(await tracksOf('more')).toEqual(await tracksOf('two'))
  })

  it('says of a recording which one was taken, and how much of it was measured, where nobody could know', async () => {
    const [left, right] = played(1).channels
    const six = [left, right, left, right, left, right]
    const silent = Array.from({ length: 3 }, () => new Float32Array(RATE))
    const files = { './Room.wav': six, './Empty.wav': silent }
    const library = libraryOf({
      '/music/First': [filed('Evening.wav', played(4)), filed('Rain.wav', played(5))],
      '/music/Second': [filed('Evening.wav', played(6))],
    })
    host = {
      ...{ ...host, library },
      ...withFiles(
        Object.fromEntries(
          Object.entries(files).map(([place, channels]) => [place, { channels, sampleRate: RATE }]),
        ),
      ),
    }
    const text = await done({ name: NAME, of: ['evening', 'rain', './Room.wav'] })
    expect(text).toMatch(
      /\n- (lib:\w+) \("Evening"\)\. 2 sounds are called "evening", and the one in "(?:First|Second)" was taken\. The others: (?!\1)lib:\w+ in "(?:First|Second)"\.\n/,
    )
    expect(text).toMatch(/\n- lib:\w+ \("Rain"\)\n/)
    expect(text).toContain(
      '\n- ./Room.wav ("Room"). ./Room.wav has 6 channels, and the first two were measured.\n',
    )
    // It is the words that measure_audio has for the same.
    const told = [
      ['evening', / sounds are called /],
      ['./Room.wav', / channels, /],
    ] as const
    for (const [of, words] of told) {
      const { text: measured } = await callTool(measureAudio, { of }, host)
      const said = measured.split('\n').find((each) => words.test(each))
      expect(said).toBeDefined()
      expect(text).toContain(`. ${said}\n`)
    }
    // It is said of one that is to be taken out as well, whether it is among them or not.
    const channels = './Room.wav has 6 channels, and the first two were measured.'
    const out = { name: NAME, forget: true, of: ['./Room.wav'] }
    expect(await done(out)).toContain(`\n- ./Room.wav ("Room"), which was taken out. ${channels}\n`)
    expect(await refusal(out)).toContain(
      `\n- ./Room.wav ("Room") is not one of them. ${channels}\n`,
    )
    // Of one that cannot be measured it is said after what is wrong with it.
    const broken = (): Promise<never> => Promise.reject(new Error('It could not be read.'))
    host = { ...host, library: { ...library, audio: broken } }
    const [, ...wrong] = (await refusal({ name: 'other', of: ['./Empty.wav', 'evening'] })).split(
      '\n',
    )
    expect(wrong[0]).toBe(
      '- ./Empty.wav ("Empty"): nothing is heard in it. ./Empty.wav has 3 channels, and the first two were measured.',
    )
    expect(wrong[1]).toMatch(
      /^- lib:\w+ \("Evening"\): It could not be read\. 2 sounds are called "evening", and /,
    )
  })

  it('is called what a person calls that music, in any letters', async () => {
    for (const name of ['my "best" ones', 'Тихие вечера', '夜の港', '🎹 late', "don't rush"]) {
      const text = await done({ name, of: [SNOW] })
      expect(text).toContain(JSON.stringify(name))
      expect(await done({ name: `  ${name.replace(' ', '\n  ')} ` })).toContain(
        `${JSON.stringify(name)}, one recording: `,
      )
    }
    expect(await names()).toHaveLength(5)
  })

  it('is one name, in whichever of two ways its letters are written', async () => {
    // As long as a name may be: written the other way, each of these letters is two signs.
    const name = 'é'.repeat(48)
    await done({ name: name.normalize('NFD'), of: [SNOW] })
    expect(await done({ name })).toContain(`"${name}", one recording: `)
    expect(await records.all('profiles')).toEqual([
      { name, record: expect.objectContaining({ title: name }) as unknown },
    ])
  })

  it('is one name with any capitals and signs, and keeps the ones it was given first', async () => {
    const [first, again] = ['Café by path', 'CAFE, by-path']
    await done({ name: first, of: [SNOW] })
    expect(await refusal({ name: again, of: [THAW] })).toContain(`a profile "${first}" already`)
    expect(await done({ name: again, add: true, of: [THAW] })).toContain(
      `"${first}" is made of 2 recordings now.`,
    )
    expect(await done({ name: again })).toContain(`"${first}", 2 recordings: `)
    expect(await names()).toEqual([first])
    // Two that are there, which only their signs tell apart, are each asked for as they are written.
    await keep('café by path', track())
    expect(await done({ name: 'café by path', forget: true })).toContain('"café by path" is forgot')
    expect(await names()).toEqual([first])
    // A name that is all signs is no other one that is.
    await done({ name: '♥', of: [SNOW] })
    expect(await refusal({ name: '★' })).toContain('no profile "★"')
    expect(await done({ name: again, forget: true })).toContain(`"${first}" is forgotten`)
    expect(await names()).toEqual(['♥'])
  })

  it.each([
    ['', /"name" is/],
    ['   ', /"name" is/],
    ['None', /"none" .*even mix/i],
    ['none!', /"none" .*even mix/i],
    ['x'.repeat(49), /48/],
  ])('is not called %j', async (name, said) => {
    expect(await refusal({ name, of: [SNOW] })).toMatch(said)
    expect([opened, await names()]).toEqual([[], []])
  })
})

// --- One that is there ----------------------------------------------------------------------------

describe('a profile that is there', () => {
  it('is told with what its recordings reached, and how far past that a piece is near enough', async () => {
    await keep(
      NAME,
      ...[track(), track({ loudness: -20, width: null }), track({ range: null, width: -17 })],
    )
    await keep('loud guitars', track({ loudness: -9, overLoudness: 8, range: 3 }))
    const bands = 'sub 0, bass 2, low mids 0, mids 0, upper mids 0, highs -3, air -6 dB'
    // Two of the three have a range and sides, and beside two there is more room than beside three.
    const quiet = `"quiet piano records", 3 recordings: loudness -20 to -16 LUFS, peaks over loudness 14 dB, range 5 LU, sides up to -14 dB beside the middle, and beside an even mix ${bands}. What lies past that by up to 2.7 LU in range, 4 dB in sides, 1.5 dB in loudness and peaks over loudness and 3 dB in the others is near enough`
    const loud = `"loud guitars", one recording: loudness -9 LUFS, peaks over loudness 8 dB, range 3 LU, sides -14 dB beside the middle, and beside an even mix ${bands}. What lies past that by up to 4 LU in range, 3 dB in loudness and peaks over loudness and 6 dB in the others is near enough`
    const lines = (await done({})).split('\n')
    expect(lines[0]).toMatch(/^2 profiles .*"profile".*make_music/)
    // Nothing leads from one to its recordings, but a recording can be held against it.
    expect(lines[0]).toMatch(
      / Which recordings it was made of is kept nowhere on purpose: measure_audio \{"of":"…","profile":"…"\} says whether one is among them\.$/,
    )
    expect(lines.slice(1)).toEqual([`- ${loud}`, `- ${quiet}`])
    expect(await done({ name: NAME })).toContain(quiet)
    expect(await done({ name: NAME })).not.toContain('guitars')
    expect((await call({})).data).toMatchObject({
      profiles: [
        {
          ...{ name: 'loud guitars', recordings: 1 },
          ...{ spans: { loudness: [-9, -9] }, room: { loudness: 3, range: 4 } },
        },
        {
          ...{ name: NAME, recordings: 3 },
          ...{ spans: { loudness: [-20, -16], sides: [null, -14] }, room: { loudness: 1.5 } },
        },
      ],
    })
  })

  it('says what its recordings measure, from the lowest to the highest of them, as it is made', async () => {
    const { channels, sampleRate } = FILES[THAW]
    const soft = { channels: channels.map((each) => each.map((x) => x / 4)), sampleRate }
    host = { ...host, ...withFiles({ ...FILES, './Soft.wav': soft }) }
    const text = await done({ name: NAME, of: [SNOW, './Soft.wav', ICE] })
    const [, low, high] = /\nWhat they measure: loudness (\S+) to (\S+) LUFS, /.exec(text) ?? []
    const known = await Promise.all([SNOW, './Soft.wav', ICE].map(wholeOf))
    const loudness = known.map((whole) => whole.loudness ?? NaN)
    expect([low, high].map(Number)).toEqual([Math.min(...loudness), Math.max(...loudness)])
    expect(Number(high) - Number(low)).toBeGreaterThan(11)
    expect(text).toContain(' and 3 dB in the others is near enough.\n')
    expect(await done({ name: 'one alone', of: [SNOW] })).toMatch(
      /\nWhat it measures: loudness -[\d.]+ LUFS, .* and 6 dB in the others is near enough\.\n/,
    )
  })

  it('is not written over: a call that would is told how it is added to', async () => {
    await keep(NAME, track(), track({ loudness: -20 }))
    const text = await refusal({ name: NAME, of: [SNOW] })
    expect(text).toMatch(/"quiet piano records".* 2 recordings/)
    expect(text).toContain('"add": true adds to it, "forget": true takes out what is in "of", ')
    expect(text).toContain(`{"name":"${NAME}","forget":true} deletes it`)
    expect(await tracksOf(NAME)).toEqual([track(), track({ loudness: -20 })])
    expect([opened, jobs]).toEqual([[], []])
  })

  it('has more of them with "add", and counts none twice', async () => {
    host = { ...host, ...withFiles({ ...FILES, './The same thaw.wav': FILES[THAW] }) }
    await done({ name: NAME, of: [SNOW] })
    const [first] = await tracksOf(NAME)
    const text = await done({
      ...{ name: NAME, add: true },
      of: [SNOW, THAW, './The same thaw.wav', ICE],
    })
    expect(text).toMatch(/"quiet piano records" .*3 recordings/)
    expect(text).toContain(`\n- ${SNOW} ("First snow"), which is counted already\n`)
    expect(text).toContain('\n- ./The same thaw.wav ("The same thaw"), which is counted already\n')
    expect(text).toContain(`\n- ${THAW} ("Slow thaw")\n`)
    // With as many of them no more are asked for.
    expect(text).not.toContain('adds some')
    const rows = [first, rowOf(await wholeOf(THAW)), rowOf(await wholeOf(ICE))]
    expect(await tracksOf(NAME)).toEqual(rows)
    expect(await done({ name: NAME, add: true, of: [ICE] })).toContain('othing was added')
    expect(await tracksOf(NAME)).toEqual(rows)
  })

  describe('with one recording that is unlike the others', () => {
    /** One low tone on both sides, which is all that is in it. */
    const HUM = './Hum.wav'
    const hum = { channels: [0, 1].map(() => tone(4, 60, [[1, 0.02]])), sampleRate: RATE }
    beforeEach(() => {
      host = { ...host, ...withFiles({ ...FILES, [HUM]: hum }) }
    })
    const between = 'and what lies between it and them counts as near enough now.'
    const oddIn = (text: string): string | undefined =>
      text.split('\n').find((line) => line.includes('lies outside the others'))

    it('says which one that is, in what and how it is taken out', async () => {
      const text = await done({ name: NAME, of: [SNOW, HUM, THAW] })
      const [, figures = '', out = ''] =
        /^\.\/Hum\.wav \("Hum"\) lies outside the others in (.*), and what lies .* now\. (\{.*\}) takes it out\.$/.exec(
          oddIn(text) ?? '',
        ) ?? []
      expect(oddIn(text)).toContain(between)
      // Three are named, the furthest first, and the others counted.
      const { profile } = (
        (await callTool(measureAudio, { of: HUM, profile: NAME }, host)).data as unknown as {
          report: Report
        }
      ).report
      const outside = (profile?.outside ?? []).map(({ figure }) => figure)
      expect(outside.length).toBeGreaterThan(4)
      expect(figures).toBe(`${outside.slice(0, 3).join(', ')} and ${outside.length - 3} more`)
      // It is said behind what they measure, which is what it is about.
      const lines = text.split('\n')
      expect(lines.indexOf(oddIn(text) ?? '')).toBe(
        lines.findIndex((line) => line.startsWith('What they measure: ')) + 1,
      )
      expect(await done(JSON.parse(out) as JsonObject)).toContain(
        '\n- ./Hum.wav ("Hum"), which was taken out\n',
      )
      expect(await tracksOf(NAME)).toHaveLength(2)
    })

    it('says so once it is there with two others, and no more where nothing was added', async () => {
      expect(oddIn(await done({ name: NAME, of: [HUM] }))).toBeUndefined()
      expect(oddIn(await done({ name: NAME, add: true, of: [SNOW] }))).toBeUndefined()
      // Which one it is, that was there before, is known by how long it lasts alone.
      const text = await done({ name: NAME, add: true, of: [THAW] })
      expect(oddIn(text)).toMatch(
        /^One that was there before, 0:04 long, lies outside the others in .*\. \{"name":"quiet piano records","forget":true,"of":\["…"\]\} takes it out\.$/,
      )
      expect(oddIn(await done({ name: NAME, add: true, of: [THAW, HUM] }))).toBeUndefined()
      // Each time that one more comes it is told again, as long as it is so.
      expect(oddIn(await done({ name: NAME, add: true, of: [ICE] }))).toContain(between)
      expect(oddIn(await done({ name: NAME, forget: true, of: [ICE] }))).toBeUndefined()
    })

    it('says nothing of any where all are of one kind', async () => {
      expect(oddIn(await done({ name: NAME, of: [SNOW, THAW, ICE] }))).toBeUndefined()
    })
  })

  it('asks for more until there are three of them, however many came last', async () => {
    await keep(NAME, track())
    expect(await done({ name: NAME, add: true, of: [SNOW] })).toContain('adds some')
    expect(await done({ name: NAME, add: true, of: [THAW] })).not.toContain('adds some')
  })

  it('has fewer of them with "forget" and what is to be taken out, and keeps the others', async () => {
    host = { ...host, ...withFiles({ ...FILES, './The same thaw.wav': FILES[THAW] }) }
    await done({ name: NAME, of: [SNOW, THAW, ICE] })
    const [snow, , ice] = await tracksOf(NAME)
    // It is known by what it measures, wherever it lies.
    const { text, data } = await call({ name: NAME, forget: true, of: ['./The same thaw.wav'] })
    expect(text).toMatch(/^"quiet piano records" is made of 2 recordings now\.\n/)
    expect(text).toContain('\n- ./The same thaw.wav ("The same thaw"), which was taken out\n')
    expect(text).toMatch(/\nWhat they measure: loudness .*\n.*\n.* adds some\.$/)
    expect(data).toMatchObject({ name: NAME, recordings: 2 })
    expect(await tracksOf(NAME)).toEqual([snow, ice])
    expect(await done({ name: NAME, forget: true, of: [SNOW] })).toContain('of one recording now.')
    expect(await tracksOf(NAME)).toEqual([ice])
  })

  it('says of what was taken out that it is gone by any name, and brings it back by the call it tells', async () => {
    host = { ...host, ...withFiles({ ...FILES, './The same thaw.wav': FILES[THAW] }) }
    await done({ name: NAME, of: [SNOW, THAW, ICE] })
    const before = await tracksOf(NAME)
    const text = await done({ name: NAME, forget: true, of: ['./The same thaw.wav'] })
    const [, , said] = text.split('\n')
    const [call = ''] = /\{.*\}/.exec(said) ?? []
    expect(said).toBe(
      `What measures the same is one recording here, so it is out of the set whatever it was named as when it was added. ${call} brings it back.`,
    )
    const { add, of } = JSON.parse(call) as JsonObject
    expect([add, of]).toEqual([true, ['./The same thaw.wav']])
    await done(JSON.parse(call) as JsonObject)
    expect(await tracksOf(NAME)).toEqual([before[0], before[2], before[1]])
    // Of several it says so once, and each is brought back by itself.
    const both = await done({ name: NAME, forget: true, of: [SNOW, THAW] })
    expect(both.split('\n')[3]).toBe(
      `What measures the same is one recording here, so they are out of the set whatever they were named as when they were added. {"name":"${NAME}","add":true,"of":["…"]} brings one back.`,
    )
    expect(both.match(/brings/g)).toHaveLength(1)
  })

  it('is left as it is where not all that is to be taken out is among them, and says how they are known', async () => {
    await done({ name: NAME, of: [SNOW, THAW] })
    const before = await tracksOf(NAME)
    const known =
      'What they are called is not kept. One is known by its file alone, so name that by its place, or ask the person where it is. A file that was changed since is another one.'
    expect(await refusal({ name: NAME, forget: true, of: [SNOW, ICE] })).toBe(
      [
        `Nothing was taken out of "${NAME}", which is made of 2 recordings.`,
        '- ./Ice.wav ("Ice") is not one of them',
        known,
      ].join('\n'),
    )
    const byName = (await refusal({ name: NAME, forget: true, of: ['Slow thaw', HUSH] })).split(
      '\n',
    )
    expect(byName[0]).toBe(`Nothing was taken out of "${NAME}", which is made of 2 recordings.`)
    expect(byName[1]).toMatch(/^- There is nothing named "Slow thaw"/)
    expect(byName.slice(2)).toEqual([known])
    expect(await refusal({ name: NAME, forget: true, of: [HUSH] })).toContain(
      `\n- ./Hush.wav ("Hush"): nothing is heard in it\n${known}`,
    )
    expect(await tracksOf(NAME)).toEqual(before)
  })

  it('is not left without any, and says how all of it is deleted', async () => {
    await done({ name: NAME, of: [SNOW, THAW] })
    expect(await refusal({ name: NAME, forget: true, of: [THAW, SNOW] })).toBe(
      `Nothing was taken out: that would leave none of "${NAME}". {"name":"${NAME}","forget":true} deletes it.`,
    )
    expect(await tracksOf(NAME)).toHaveLength(2)
  })

  it('is forgotten alone, and says what becomes of the pieces that go by it', async () => {
    for (const name of ['quiet piano', NAME, 'loud guitars']) await keep(name, track())
    expect(await done({ name: 'quiet piano', forget: true })).toBe(
      '"quiet piano" is forgotten. A piece that goes by it is read beside an even mix until there is a profile of that name again.',
    )
    expect(await names()).toEqual(['loud guitars', NAME])
  })

  it('is neither added to, told nor forgotten where its name is another', async () => {
    await keep('loud guitars', track())
    await keep(NAME, track())
    const calls: readonly JsonObject[] = [
      ...[{ add: true, of: [SNOW] }, { forget: true, of: [SNOW] }, { forget: true }, {}],
    ]
    for (const args of calls) {
      const text = await refusal({ name: 'quiet pianos', ...args })
      expect(text).toContain('no profile "quiet pianos"')
      // The one that was most likely meant comes first.
      expect(text).toContain('"quiet piano records" and "loud guitars"')
      // That a new one is made without "add" is said where there is one to be left out.
      expect(text.includes('Without "add" a new one is made.'), text).toBe(args.add === true)
    }
    expect([opened, await names()]).toEqual([[], ['loud guitars', NAME]])
  })

  it('is told as one that cannot be read, where a later version wrote it, and is left as it is', async () => {
    const later = { format: 2, title: 'later', tracks: [{ density: 4 }] }
    await records.keep('profiles', 'later', later)
    await keep(NAME, track())
    const text = await done({})
    expect(text).toMatch(/\n- The profile "later" cannot be read here: .*make it again\.\n/)
    expect(text).toContain(`\n- "${NAME}", one recording: `)
    expect(await refusal({ name: 'later', add: true, of: [SNOW] })).toMatch(
      /"later" cannot be read/,
    )
    expect(await records.get('profiles', 'later')).toEqual(later)
    await done({ name: 'later', forget: true })
    expect(await names()).toEqual([NAME])
  })

  const text = '-16'
  it.each<[string, JsonObject]>([
    ['of another form', { format: 2 }],
    ['with no name', { title: null }],
    ['of no recordings', { tracks: [] }],
    ['whose recordings are a text', { tracks: 'two' }],
    ['whose recordings are nothing', { tracks: [track(), null] }],
    ...['loudness', 'range', 'width', 'overLoudness'].map((figure): [string, JsonObject] => [
      `with a text for the ${figure} of one`,
      { tracks: [track(), track({ [figure]: text })] },
    ]),
    // Seven letters, as there are seven bands.
    ['with a text for the balance of one', { tracks: [track({ balance: 'nothing' })] }],
    ['with a balance of two bands', { tracks: [track({ balance: [0, 2] })] }],
    ['with a text for a band', { tracks: [track({ balance: [0, 2, 0, 0, 0, -3, text] })] }],
  ])('is told as one that cannot be read, where it was changed to one %s', async (_, changed) => {
    const kept = { format: 1, title: 'ours', tracks: [track()] }
    await records.keep('profiles', 'ours', { ...kept, ...changed })
    expect(await done({})).toMatch(/\n- The profile "ours" cannot be read here: .*make it again\./)
    expect((await call({})).data).toEqual({ profiles: [] })
  })
})

it('says how a first one is made, where there is none', async () => {
  const text = await done({})
  expect(text).toMatch(/^No profile is kept\. \{"name":.*"of":\[.*\]\} makes one of recordings /)
  const none = await refusal({ name: NAME })
  expect(none).toBe(`There is no profile "${NAME}". None is kept. With "of" one is made.`)
  // Where all that there were are forgotten nobody can say that none was made.
  await keep(NAME, track())
  await done({ name: NAME, forget: true })
  expect(await done({})).toBe(text)
  expect(await refusal({ name: NAME })).toBe(none)
})

it('names eight of many where one is not there, and counts the rest', async () => {
  for (let number = 10; number < 22; number++) await keep(`music ${number}`, track())
  const text = await refusal({ name: NAME })
  expect(text.match(/"music \d+"/g)).toHaveLength(8)
  expect(text).toContain(' and 4 more. ')
})

// --- A folder ------------------------------------------------------------------------------------------

describe('a folder', () => {
  /** A disk with these folders, what lies in each of them by name, how many more folders do, and how many of those were not looked into to the end. */
  function withFolders(
    folders: Readonly<
      Record<
        string,
        readonly [sounds: string[], folders: string[], others?: number, unseen?: number]
      >
    >,
  ) {
    const openFolder: ToolHost['openFolder'] = (place) => {
      if (!Object.hasOwn(folders, place)) return Promise.resolve(undefined)
      const [sounds, named, others, unseen] = folders[place]
      const more = {
        ...(others !== undefined && { others }),
        ...(unseen !== undefined && { unseen }),
      }
      return Promise.resolve({ sounds, folders: named, ...more })
    }
    host = { ...host, openFolder }
  }
  const [EVENING, LATER] = ['~/Music/Evening', '~/Music/Later']

  it('stands for the sound files that lie in it, beside what else is named', async () => {
    host = {
      ...host,
      ...withFiles({
        ...FILES,
        [`${EVENING}/a.wav`]: FILES[SNOW],
        [`${EVENING}/b.wav`]: FILES[THAW],
      }),
    }
    withFolders({ [EVENING]: [['a.wav', 'b.wav'], ['Old']], [`${EVENING}/`]: [['a.wav'], []] })
    const text = await done({ name: NAME, of: [` ${EVENING} `, ICE] })
    for (const each of [`${EVENING}/a.wav ("a")`, `${EVENING}/b.wav ("b")`, './Ice.wav ("Ice")']) {
      expect(text).toContain(`\n- ${each}\n`)
    }
    expect(await tracksOf(NAME)).toHaveLength(3)
    // What lies in the folders in it is not counted, which is said where some are left out.
    expect(text).toContain(
      `\nThe folder "Old" in "${EVENING}" was left out: name it as well, with "add".\nWhat they measure: `,
    )
    // It is one to be taken out as well, however the way to it ends.
    expect(await done({ name: NAME, forget: true, of: [`${EVENING}/`] })).toContain(
      `\n- ${EVENING}/a.wav ("a"), which was taken out\n`,
    )
    expect(await tracksOf(NAME)).toHaveLength(2)
  })

  /** What a call for these says of the folders that it left out. */
  const leftOut = async (...of: readonly string[]): Promise<readonly string[]> => {
    await call({ name: NAME, forget: true })
    return (await done({ name: NAME, of: [...of] }))
      .split('\n')
      .filter((line) => line.includes('left out'))
  }

  it('says which folders in it were left out, by their names, unless they are named too', async () => {
    const [a, old, c] = [`${EVENING}/a.wav`, `${EVENING}/Old/b.wav`, `${LATER}/c.wav`]
    const files = { [a]: FILES[SNOW], [old]: FILES[THAW], [c]: FILES[ICE] }
    host = { ...host, ...withFiles({ ...FILES, ...files }) }
    const said = (folders: string, place = EVENING): string =>
      `The folders ${folders} in "${place}" were left out: name them as well, with "add".`
    withFolders({
      [EVENING]: [['a.wav'], ['Early', 'Late', 'Old']],
      [`${EVENING}/`]: [['a.wav'], ['Early', 'Old'], 3],
      [`${EVENING}/Old`]: [['b.wav'], []],
      [LATER]: [['c.wav'], ['A', 'B', 'C', 'D', 'E', '"F"']],
    })
    expect(await leftOut(EVENING)).toEqual([said('"Early", "Late" and "Old"')])
    expect(await leftOut(LATER, `${EVENING}/`)).toEqual([
      said('"A", "B", "C", "D", "E" and "\\"F\\""', LATER),
      said('"Early" and "Old"', `${EVENING}/`),
    ])
    // One of which something is named besides was not left out.
    expect(await leftOut(EVENING, `${EVENING}/Old`)).toEqual([said('"Early" and "Late"')])
    expect(await leftOut(old, `${EVENING}/`)).toEqual([
      `The folder "Early" in "${EVENING}/" was left out: name it as well, with "add".`,
    ])
    expect(await leftOut(`${EVENING}/Old`)).toEqual([])
    // Nothing is left out of what is taken out.
    await done({ name: NAME, add: true, of: [EVENING, ICE] })
    expect(await done({ name: NAME, forget: true, of: [EVENING] })).not.toContain('left out')
  })

  it('names as many of those that were left out as there is room for, and counts the rest', async () => {
    const files = { [`${EVENING}/a.wav`]: FILES[SNOW], [`${LATER}/c.wav`]: FILES[ICE] }
    host = { ...host, ...withFiles({ ...FILES, ...files }) }
    const many = Array.from({ length: 300 }, (_, n) => `Evening ${n + 100}`)
    withFolders({ [EVENING]: [['a.wav'], many], [LATER]: [['c.wav'], many] })
    const [one, ...none] = await leftOut(EVENING)
    expect([none, one.length < 3200, one.length > 2900]).toEqual([[], true, true])
    const told = one.match(/"Evening \d+"/g) ?? []
    expect(told[0]).toBe('"Evening 100"')
    expect(one).toContain(` and ${300 - told.length} more in "${EVENING}" were left out: `)
    // Two of them share the room.
    const both = await leftOut(EVENING, LATER)
    expect(both).toHaveLength(2)
    expect(both.join('').length).toBeLessThan(3400)
  })

  it('says it of one of which only some is named, and of one whose name is the beginning of another', async () => {
    const lie = ['a', 'Old/b', 'Old/c', 'Old 2/d', 'Old 2/Deep/e'].map(
      (name) => `${EVENING}/${name}.wav`,
    )
    const files = Object.fromEntries(
      lie.map((place, n) => [place, [FILES[SNOW], FILES[THAW], FILES[ICE]][n % 3]]),
    )
    host = { ...host, ...withFiles({ ...FILES, ...files }) }
    withFolders({
      [EVENING]: [['a.wav'], ['Old', 'Old 2']],
      [`${EVENING}/Old`]: [['b.wav', 'c.wav'], []],
      [`${EVENING}/Old 2`]: [['d.wav'], ['Deep']],
      [`${EVENING}/Old 2/Deep`]: [['e.wav'], []],
    })
    const [, b, c, d, e] = lie
    const but = (name: string): string =>
      `The folder "${name}" in "${EVENING}" was left out, but for what was named of it: name it as well, with "add".`
    const whole = (name: string, place = EVENING): string =>
      `The folder "${name}" in "${place}" was left out: name it as well, with "add".`
    expect(await leftOut(EVENING, `${EVENING}/Old 2`)).toEqual([
      whole('Old'),
      whole('Deep', `${EVENING}/Old 2`),
    ])
    expect(await leftOut(EVENING, b, d, e)).toEqual([but('Old')])
    expect(await leftOut(EVENING, b, c, d)).toEqual([but('Old 2')])
    expect(await leftOut(EVENING, b, c, d, `${EVENING}/Old 2/Deep`)).toEqual([])
    expect(await leftOut(EVENING, b)).toEqual([
      `The folders "Old" and "Old 2" in "${EVENING}" were left out, but for what was named of them: name them as well, with "add".`,
    ])
  })

  it('knows one that is named for the same, in whatever way its place is written', async () => {
    const whole = (place: string): string => place.replace(/^~/, '/home/me').replace(/\/$/, '')
    const [a, b] = [`${EVENING}/a.wav`, `${whole(EVENING)}/Old/b.wav`]
    host = { ...host, ...withFiles({ ...FILES, [a]: FILES[SNOW], [b]: FILES[THAW] }) }
    withFolders({
      [EVENING]: [['a.wav'], ['Old']],
      [`${EVENING}/Old`]: [['b.wav'], []],
      [`${whole(EVENING)}/Old/`]: [['b.wav'], []],
    })
    // It was started in that folder, in which what was made here does not lie for all that.
    const from = `${whole(EVENING)}/Old`
    host = {
      ...host,
      wholePlace: (place) => (/^[~/]/.test(place) ? whole(place) : `${from}/${place}`),
    }
    expect(await leftOut(EVENING, `${from}/`)).toEqual([])
    expect(await leftOut(EVENING, b)).toEqual([])
    await keepPiece()
    expect(await leftOut(EVENING, 'harbour-at-six@1')).toEqual([
      `The folder "Old" in "${EVENING}" was left out: name it as well, with "add".`,
    ])
  })

  it('that holds more than one call takes is told with what lies in it, and nothing is measured', async () => {
    const many = Array.from({ length: 24 }, (_, n) => `take ${n + 1}.wav`)
    withFolders({ [EVENING]: [many, []], [LATER]: [['last.wav'], []] })
    const text = await refusal({ name: NAME, of: [EVENING, LATER] })
    expect(text).toBe(
      [
        'These are 25 recordings, and one call takes 24 at most. Three to ten of one kind are best, so name those by their places.',
        `- "${EVENING}" has 24 sound files: ${many
          .slice(0, -1)
          .map((name) => `"${name}"`)
          .join(', ')} and "take 24.wav"`,
        `- "${LATER}" has 1 sound file: "last.wav"`,
      ].join('\n'),
    )
    expect([opened, jobs, await names()]).toEqual([[], [], []])
    // As many as one call takes are looked for.
    withFolders({ [EVENING]: [many, []] })
    expect(await refusal({ name: NAME, of: [EVENING] })).toMatch(
      /^Nothing was kept: 24 of the 24 recordings cannot be measured\./,
    )
  })

  it('has as many of its names told as there is room for, and the rest counted', async () => {
    const short = Array.from({ length: 900 }, (_, n) => String(n).padStart(3, '0'))
    const long = short.map((name) => `${name} ${'x'.repeat(40)}.wav`)
    withFolders({ [EVENING]: [long, []] })
    const text = await refusal({ name: NAME, of: [EVENING] })
    const told = text.match(/"\d{3} x+\.wav"/g) ?? []
    expect(text).toContain(` has 900 sound files: "000 xx`)
    expect(text).toMatch(new RegExp(` and ${900 - told.length} more$`))
    expect(told.length).toBeGreaterThan(40)
    expect(text.length).toBeLessThan(3500)
    // Two of them share the room, and it is that of names as they are written.
    withFolders({ [EVENING]: [short, []], [LATER]: [short, []] })
    const both = await refusal({ name: NAME, of: [EVENING, LATER] })
    expect(both.match(/ and \d+ more$/gm)).toHaveLength(2)
    expect(both.length).toBeLessThan(3500)
  })

  it.each<[string, [names: string[], others?: number, unseen?: number], string]>([
    [
      'has others in it',
      [['Early', 'Late']],
      `There is no sound file in "${EVENING}" itself. The folders in it: "Early" and "Late". Name one of them by its place, or the files.`,
    ],
    [
      'has another one in it',
      [['Early']],
      `There is no sound file in "${EVENING}" itself. The folder in it: "Early". Name one of them by its place, or the files.`,
    ],
    [
      'has others in it that all have some',
      [['Early', 'Late'], 0],
      `There is no sound file in "${EVENING}" itself. The folders in it: "Early" and "Late". Name one of them by its place, or the files.`,
    ],
    [
      'has some in it that have none, and are not named',
      [['Early', 'Late'], 7],
      `There is no sound file in "${EVENING}" itself. The folders in it that have some: "Early" and "Late". Name one of them by its place, or the files. In the 7 others none was found.`,
    ],
    [
      'has one in it that has none',
      [['Early'], 1],
      `There is no sound file in "${EVENING}" itself. The folder in it that has some: "Early". Name one of them by its place, or the files. In the other one none was found.`,
    ],
    [
      'has none in it either',
      [[], 7],
      `There is no sound file in "${EVENING}", and none was found in the 7 folders in it. Name another one, or the files.`,
    ],
    [
      'has none in the one in it either',
      [[], 1],
      `There is no sound file in "${EVENING}", and none was found in the folder in it. Name another one, or the files.`,
    ],
    [
      'is empty',
      [[], 0],
      `There is no sound file in "${EVENING}", and no folder. Name another one, or the files.`,
    ],
    [
      'has some in it that were not looked into to the end',
      [[], 450, 50],
      `There is no sound file in "${EVENING}", and none was found in the 450 folders in it, but 50 of them were not looked into to the end. Name one further in by its place, or the files.`,
    ],
    [
      'has some in it of which none was looked into to the end',
      [[], 450, 450],
      `There is no sound file in "${EVENING}", and none was found in the 450 folders in it, but none of them was looked into to the end. Name one further in by its place, or the files.`,
    ],
    [
      'has one in it that was not looked into to the end, and one that was',
      [[], 2, 1],
      `There is no sound file in "${EVENING}", and none was found in the 2 folders in it, but one of them was not looked into to the end. Name one further in by its place, or the files.`,
    ],
    [
      'has one in it, which was not looked into to the end',
      [[], 1, 1],
      `There is no sound file in "${EVENING}", and none was found in the folder in it, but it was not looked into to the end. Name one further in by its place, or the files.`,
    ],
    [
      'has some in it that have some, and more that were not looked into to the end',
      [['Early', 'Late'], 200, 7],
      `There is no sound file in "${EVENING}" itself. The folders in it that have some: "Early" and "Late". Name one of them by its place, or the files. In the 200 others none was found, but 7 of them were not looked into to the end, so one further in can be named too.`,
    ],
    [
      'has one in it that has some, and one that was not looked into to the end',
      [['Early'], 1, 1],
      `There is no sound file in "${EVENING}" itself. The folder in it that has some: "Early". Name one of them by its place, or the files. In the other one none was found, but it was not looked into to the end, so one further in can be named too.`,
    ],
    [
      'has some in it that were all looked into to the end',
      [['Early'], 7, 0],
      `There is no sound file in "${EVENING}" itself. The folder in it that has some: "Early". Name one of them by its place, or the files. In the 7 others none was found.`,
    ],
  ])('without a sound file is told as one that %s', async (_, folders, said) => {
    withFolders({ [EVENING]: [[], ...folders], [LATER]: [['last.wav'], []] })
    expect(await refusal({ name: NAME, of: [LATER, EVENING] })).toBe(said)
    expect([opened, await names()]).toEqual([[], []])
  })

  it('is told whole with what lies in it, however long the names are, since they are sent again', async () => {
    const [deep, inner] = [
      '~/Music/Records from the last years/Slow and quiet piano, close to the strings',
      'The second evening, played on the old upright piano in the hall',
    ]
    withFolders({ [deep]: [[], [inner]] })
    expect(await refusal({ name: NAME, of: [deep] })).toBe(
      `There is no sound file in "${deep}" itself. The folder in it: "${inner}". Name one of them by its place, or the files.`,
    )
    const takes = Array.from({ length: 25 }, (_, n) => `${inner}, "take" ${n + 1}.wav`)
    withFolders({ [deep]: [takes, []] })
    const text = await refusal({ name: NAME, of: [deep] })
    expect(text).toContain(`\n- "${deep}" has 25 sound files: ${JSON.stringify(takes[0])}, `)
    // One is named even where that takes more than its share of the room.
    const places = Array.from({ length: 24 }, (_, n) => `${EVENING}/${n}`)
    withFolders(
      Object.fromEntries(places.map((place) => [place, [[`${'x'.repeat(150)}.wav`, 'b.wav'], []]])),
    )
    expect(
      (await refusal({ name: NAME, of: places })).match(/: "x+\.wav" and "b\.wav"$/gm),
    ).toHaveLength(24)
  })

  it('in which something cannot be measured is told with the names of all else in it', async () => {
    host = {
      ...host,
      ...withFiles({ [`${EVENING}/a.wav`]: FILES[SNOW], [`${EVENING}/hush.wav`]: FILES[HUSH] }),
    }
    withFolders({ [EVENING]: [['a.wav', 'gone.wav', 'hush.wav'], []] })
    const again = 'Send all of it again, with what is right in their place or without them'
    expect(await refusal({ name: NAME, of: [EVENING] })).toBe(
      [
        'Nothing was kept: 1 of the 3 recordings cannot be measured.',
        `- There is no file at "${EVENING}/gone.wav".`,
        `${again}: "of": ["${EVENING}/a.wav","${EVENING}/hush.wav"]`,
      ].join('\n'),
    )
    // What is sent again names no folder any more, so that one was left out in it is told here.
    withFolders({ [EVENING]: [['a.wav', 'gone.wav'], ['Old']] })
    expect(await refusal({ name: NAME, of: [EVENING] })).toBe(
      [
        'Nothing was kept: 1 of the 2 recordings cannot be measured.',
        `- There is no file at "${EVENING}/gone.wav".`,
        `The folder "Old" in "${EVENING}" was left out: name it as well.`,
        `${again}: "of": ["${EVENING}/a.wav"]`,
      ].join('\n'),
    )
    withFolders({ [EVENING]: [['a.wav', 'hush.wav'], []] })
    expect(await refusal({ name: NAME, of: [EVENING] })).toContain(
      `\n- ${EVENING}/hush.wav ("hush"): nothing is heard in it\n${again}: "of": ["${EVENING}/a.wav"]`,
    )
    withFolders({ [EVENING]: [['hush.wav'], []] })
    expect(await refusal({ name: NAME, of: [EVENING] })).toMatch(/\nSend all of it again\.$/)
  })

  it('that cannot be read is told as one, and the name of a sound is looked for in no folder', async () => {
    const asked: string[] = []
    const openFolder = (place: string): Promise<never> => {
      asked.push(place)
      return Promise.reject(new Error(`"${place}" cannot be read.`))
    }
    host = { ...host, openFolder }
    expect(await refusal({ name: NAME, of: ['harbour', EVENING] })).toBe(
      `make_profile failed: "${EVENING}" cannot be read.`,
    )
    expect(asked).toEqual([EVENING])
  })
})

// --- What cannot be measured -------------------------------------------------------------------------

describe('a recording that cannot be measured', () => {
  it('keeps nothing of the call, which says of each what is wrong with it', async () => {
    const text = await refusal({ name: NAME, of: [SNOW, HUSH, KNOCK] })
    expect(text).toMatch(/^Nothing was kept.* 2 of .*3/)
    expect(text).toMatch(/\n- \.\/Hush\.wav \("Hush"\): nothing is heard in it\n/)
    expect(text).toMatch(/\n- \.\/Knock\.wav \("Knock"\): .*0\.3 s.*0\.4 s/)
    expect(text).not.toContain('snow')
    expect(await names()).toEqual([])
    expect(text).toMatch(
      /\nSend all of it again, with what is right in their place or without them\.$/,
    )
    await keep(NAME, track())
    await refusal({ name: NAME, add: true, of: [SNOW, HUSH] })
    expect(await tracksOf(NAME)).toEqual([track()])
    expect(await refusal({ name: 'one', of: [HUSH] })).toBe(
      [
        'Nothing was kept: the recording cannot be measured.',
        '- ./Hush.wav ("Hush"): nothing is heard in it',
        'Send all of it again.',
      ].join('\n'),
    )
  })

  it('is told of before any is opened, where it is not there', async () => {
    await host.works.keep(workOf('Harbour at six'), [played(5)])
    const text = await refusal({ name: NAME, of: [SNOW, './Gone.wav', 'harbour-at-sea'] })
    expect(text).toContain('\n- There is no file at "./Gone.wav".\n')
    expect(text).toMatch(/\n- There is nothing named "harbour-at-sea".* Nearest: harbour-at-six/)
    expect([opened, jobs, await names()]).toEqual([[], [], []])
  })

  it('is told as recordings that are kept as figures alone, where it has the name of a profile', async () => {
    await keep('loud guitars', track(), track())
    expect(await refusal({ name: NAME, of: [SNOW, 'Loud guitars'] })).toContain(
      '\n- "loud guitars" is a profile of 2 recordings, and no sound is kept of one. Name its recordings themselves.\n',
    )
    expect(await names()).toEqual(['loud guitars'])
  })

  it('is told of by its name, where it cannot be opened any more', async () => {
    const openFile = (place: string): Promise<PlanarAudio> =>
      place === THAW
        ? Promise.reject(new Error('The disk is gone.'))
        : Promise.resolve(FILES[place])
    host = { ...host, openFile }
    const text = await refusal({ name: NAME, of: [SNOW, THAW] })
    expect(text).toContain(`\n- ${THAW} ("Slow thaw"): The disk is gone.\n`)
    expect(await names()).toEqual([])
  })
})

// --- Calls that do not go together --------------------------------------------------------------------

it.each<[JsonObject, RegExp]>([
  [{ of: [SNOW] }, /"name" is/],
  [{ forget: true }, /"name" is/],
  [{ add: true }, /"name" is/],
  [{ name: NAME, add: true }, /"add" needs "of"/],
  [{ name: NAME, forget: true, add: true }, /"add" .*"forget"/],
  [{ name: NAME, forget: true, add: true, of: [SNOW] }, /"add" .*"forget"/],
])('does nothing for %j, and says what is wrong with it', async (args, said) => {
  await keep(NAME, track())
  expect(await refusal(args)).toMatch(said)
  expect(await tracksOf(NAME)).toEqual([track()])
  expect(opened).toEqual([])
})

it('says that nothing is kept here, where a host keeps nothing', async () => {
  host = { ...host, records: undefined }
  const calls: readonly JsonObject[] = [
    ...[{}, { name: NAME, of: [SNOW] }, { name: NAME, forget: true }],
  ]
  for (const args of calls) expect(await refusal(args)).toContain('othing is kept here')
  expect(opened).toEqual([])
})

// --- How a call goes ---------------------------------------------------------------------------------

describe('a call that takes long', () => {
  it('says how far it is, and how many recordings are measured', async () => {
    const heard: [number, string][] = []
    const onProgress: ToolRun['onProgress'] = (done, said) =>
      heard.push([Number(done.toFixed(2)), said])
    await call({ name: NAME, of: [SNOW, THAW, ICE] }, { onProgress })
    // Finding them is a tenth of the way, and each of them the same share of the rest.
    expect(heard).toEqual([
      [0, 'looking for the recordings'],
      [0.1, '0 of 3 recordings are measured'],
      [0.4, '1 of 3 recordings are measured'],
      [0.7, '2 of 3 recordings are measured'],
    ])
  })

  it.each([1, 2])('keeps nothing once it was ended, with %i of 3 measured', async (count) => {
    const ending = new AbortController()
    const enough = new Error('enough')
    const onProgress = (_: number, said: string): void => {
      if (said.startsWith(`${count} of`)) ending.abort(enough)
    }
    const asked = call({ name: NAME, of: [SNOW, THAW, ICE] }, { signal: ending.signal, onProgress })
    await expect(asked).rejects.toBe(enough)
    // What went on without it would be done by now: another one is measured whole.
    await done({ name: 'another', of: [SNOW] })
    expect(await names()).toEqual(['another'])
    // The one that was in hand can be measured to its end, and none is begun after it.
    expect(jobs.length - 1).toBeLessThanOrEqual(count + 1)
  })

  /** Work that begins when `open` is called, for calls that wait for next to nothing. */
  function held(): () => void {
    let open = (): void => undefined
    const gate = new Promise<void>((resolve) => (open = resolve))
    const run = ((...its) => gate.then(() => counting.run(...its) as unknown)) as Workers['run']
    host = { ...host, making: new Making(5), workers: { width: 1, run } }
    return () => open()
  }

  it('goes on after its answer, and is waited for by the name alone', async () => {
    const open = held()
    const begun = await call({ name: NAME, of: [SNOW, THAW] })
    let { text, failed } = begun
    expect(failed).toBeUndefined()
    expect(text).toContain(
      '"quiet piano records" is being measured: 10% is done, 0 of 2 recordings are measured.\n',
    )
    expect(text).toContain(`{"name":"${NAME}"}`)
    expect(await names()).toEqual([])
    expect(await call({ name: NAME })).toEqual(begun)
    open()
    while (text.includes('is being measured')) ({ text, failed } = await call({ name: NAME }))
    expect(failed, text).toBeUndefined()
    expect(text).toContain(`\n- ${SNOW} ("First snow")\n`)
    expect(await tracksOf(NAME)).toHaveLength(2)
    // The call that began it can also be sent again, and is no other one.
    expect(jobs).toEqual(['measure', 'measure'])
  })

  it('is what the same call waits for, when it is sent again', async () => {
    const open = held()
    const args = { name: NAME, of: [SNOW, THAW] }
    let { text } = await call(args)
    open()
    while (text.includes('is being measured')) ({ text } = await call(args))
    expect(text).toContain(`\n- ${SNOW} ("First snow")\n`)
    expect(jobs).toEqual(['measure', 'measure'])
  })

  it('is answered in full to the same call, also where it was over before that came', async () => {
    const open = held()
    const args = { name: NAME, of: [SNOW, THAW] }
    await call(args)
    open()
    await vi.waitFor(async () => expect(await names()).toEqual([NAME]), { timeout: 20_000 })
    expect(await done(args)).toContain(`\n- ${SNOW} ("First snow")\n`)
    // That was the answer to it. From now on the name is taken.
    expect(await refusal(args)).toContain('"add": true')
  })

  /** Sends a call until it is over. */
  async function whole(args: JsonObject): Promise<ToolAnswer> {
    let answer = await call(args)
    while (answer.text.includes('is being measured: ')) answer = await call(args)
    return answer
  }

  it('says that what is there already goes with it, where there is a profile already', async () => {
    held()
    const forget = `{"name":"${NAME}","forget":true}`
    const ofNew = await done({ name: NAME, of: [SNOW] })
    expect(ofNew).toMatch(/ends it\.$/)
    expect(await done({ name: NAME })).toBe(ofNew)
    await done({ name: NAME, forget: true })
    await keep(NAME, track(), track({ loudness: -20 }), track({ loudness: -18 }))
    const ofMore = await done({ name: NAME, add: true, of: [SNOW] })
    expect(ofMore).toContain(
      ` ${forget} ends it, and deletes all of the profile that is there already.`,
    )
    expect(await done({ name: NAME })).toBe(ofMore)
    expect(await tracksOf(NAME)).toHaveLength(3)
    // It is there, and is told of once.
    expect((await done({})).match(/^- .*/gm)).toHaveLength(1)
    expect(await refusal({ name: 'loud guitars' })).toBe(
      `There is no profile "loud guitars". There is "${NAME}". With "of" one is made.`,
    )
  })

  it('is told of as one that is being measured, wherever it is named before it is there', async () => {
    const open = held()
    // Something else that is being made is no profile.
    const make = (): Promise<never> => new Promise(() => undefined)
    await host.making.order({ name: 'harbour-at-six', content: '{}', make })
    await call({ name: NAME, of: [SNOW, THAW] })
    const waits = `"${NAME}" is being measured. make_profile with {"name":"${NAME}"} and nothing else waits for it`
    const others: readonly JsonObject[] = [{ add: true, of: [ICE] }, { of: [ICE] }]
    for (const args of others) {
      expect(await refusal({ name: NAME.toUpperCase(), ...args })).toBe(
        `${waits}, and then "add": true adds to it. Another name makes another one.`,
      )
    }
    // To take out what is being put in is another call than the one that puts it in.
    expect(await refusal({ name: NAME, forget: true, of: [SNOW, THAW] })).toBe(
      `${waits}, and then some can be taken out.`,
    )
    expect(await done({})).toBe(`No profile is kept yet.\n- ${waits}.`)
    // Whoever asks for another one hears of it as well.
    expect(await refusal({ name: 'loud guitars' })).toBe(
      `There is no profile "loud guitars". None is kept. ${waits}. With "of" one is made.`,
    )
    await keep('loud guitars', track())
    expect((await done({})).split('\n').slice(1)).toEqual([
      expect.stringMatching(/^- "loud guitars", one recording: /),
      `- ${waits}.`,
    ])
    const beside: readonly ToolAnswer[] = [
      await callTool(measureAudio, { of: ICE, profile: NAME.toUpperCase() }, host),
      await callTool(makeMusic, { from: 'short', profile: NAME }, host),
    ]
    for (const { text, failed } of beside) {
      expect([text, failed]).toEqual([`profile: ${waits}, and then it can be named here.`, true])
    }
    open()
    expect((await whole({ name: NAME })).text).toContain('is kept: what 2 recordings measure')
    expect((await whole({ name: NAME, add: true, of: [ICE] })).text).toContain('3 recordings now')
    expect(await tracksOf(NAME)).toHaveLength(3)
    expect((await done({})).match(/^- .*/gm)).toHaveLength(2)
  })

  it('that came to nothing is told of as that, and leaves its name to the next', async () => {
    const open = held()
    await call({ name: NAME, of: [SNOW, HUSH] })
    open()
    await vi.waitFor(() => expect(host.making.isGoingOn(whileMeasured(NAME))).toBe(false), {
      timeout: 20_000,
    })
    const lost = `"${NAME}" was to be measured, and nothing of it is kept. make_profile with {"name":"${NAME}"} and nothing else tells why.`
    expect(await done({})).toBe(`No profile is kept yet.\n- ${lost}`)
    const none = `There is no profile "${NAME}". None is kept. ${lost}`
    expect(await refusal({ name: NAME, add: true, of: [ICE] })).toBe(
      `${none} Without "add" a new one is made.`,
    )
    expect(await refusal({ name: NAME, forget: true, of: [ICE] })).toBe(none)
    const beside = await callTool(measureAudio, { of: ICE, profile: NAME }, host)
    expect(beside.text).toMatch(/^profile: There is no profile /)
    expect(beside.text).toContain(lost)
    // Whoever leaves the wrong one out is not sent to wait for what is over.
    expect((await whole({ name: NAME, of: [SNOW, THAW] })).text).toContain(
      `"${NAME}" is kept: what 2 recordings measure`,
    )
    expect(await done({ name: NAME })).toMatch(/^"quiet piano records", 2 recordings: /)
  })

  it('that came to nothing is why, for whoever asks by its name alone', async () => {
    const open = held()
    await call({ name: NAME, of: [SNOW, HUSH] })
    open()
    const { text, failed } = await whole({ name: NAME })
    expect(failed, text).toBe(true)
    expect(text).toContain('Nothing was kept: 1 of the 2 recordings cannot be measured.')
    expect(await refusal({ name: NAME })).toBe(
      `There is no profile "${NAME}". None is kept. With "of" one is made.`,
    )
  })

  it('is told as it is now, where more was added before anybody asked what became of it', async () => {
    const first = { name: NAME, of: [SNOW, THAW] }
    for (const again of [{ name: NAME }, first]) {
      const open = held()
      await call(first)
      open()
      await vi.waitFor(async () => expect(await names()).toEqual([NAME]), { timeout: 20_000 })
      await whole({ name: NAME, add: true, of: [ICE] })
      const now = await call(again)
      expect(now.text).toMatch(/^"quiet piano records", 3 recordings: loudness /)
      expect(now.data).toMatchObject({ name: NAME, recordings: 3 })
      expect(await call({ name: NAME })).toEqual(now)
      await done({ name: NAME, forget: true })
    }
  })

  /**
   * Calls that wait for next to nothing, each done before anybody asks what
   * came of it. It sends one, and waits until the profile has so many recordings.
   */
  function unheard(): (args: JsonObject & { name: string }, count: number) => Promise<void> {
    let gate = Promise.resolve()
    const run = ((...its) => gate.then(() => counting.run(...its) as unknown)) as Workers['run']
    host = { ...host, making: new Making(5), workers: { width: 1, run } }
    return async (args, count) => {
      let open = (): void => undefined
      gate = new Promise((resolve) => (open = resolve))
      expect((await call(args)).text).toContain('is being measured: ')
      open()
      const isDone = async () => expect(await tracksOf(args.name)).toHaveLength(count)
      await vi.waitFor(isDone, { timeout: 20_000 })
    }
  }

  it('is no answer to a call that comes after what it did was undone', async () => {
    await done({ name: NAME, of: [SNOW, THAW] })
    const [add, takeOut] = ['add', 'forget'].map((does) => ({
      name: NAME,
      [does]: true,
      of: [ICE],
    }))
    const send = unheard()
    await send(add, 3)
    await send(takeOut, 2)
    // Each of the two is held by now, and the one undoes the other.
    for (const [args, count] of [
      [add, 3],
      [takeOut, 2],
      [add, 3],
    ] as const) {
      jobs = []
      const { text, failed } = await whole(args)
      expect(failed, text).toBeUndefined()
      expect(text).toContain(`"${NAME}" is made of ${count} recordings now.\n- ${ICE} ("Ice")`)
      expect(await tracksOf(NAME)).toHaveLength(count)
      expect(jobs).toEqual(['measure'])
    }
  })

  it('adds again what is missing of what it added, and counts nothing twice', async () => {
    await done({ name: NAME, of: [ICE] })
    const both = { name: NAME, add: true, of: [SNOW, THAW] }
    await unheard()(both, 3)
    await whole({ name: NAME, forget: true, of: [THAW] })
    expect(await tracksOf(NAME)).toHaveLength(2)
    const { text, failed } = await whole(both)
    expect(failed, text).toBeUndefined()
    expect(text).toContain(`"${NAME}" is made of 3 recordings now.\n`)
    expect(await tracksOf(NAME)).toHaveLength(3)
  })

  it('makes a profile once more that another program has deleted since', async () => {
    const args = { name: NAME, of: [SNOW] }
    await unheard()(args, 1)
    await records.drop('profiles', NAME)
    expect((await whole(args)).text).toContain(`"${NAME}" is kept: what one recording measures`)
    expect(await names()).toEqual([NAME])
  })

  it('is told as it is now, and not measured again, where all that it did is still so', async () => {
    await done({ name: NAME, of: [SNOW, THAW] })
    const send = unheard()
    const [add, takeOut] = [
      { name: NAME, add: true, of: [ICE] },
      { name: NAME, forget: true, of: [SNOW] },
    ]
    await send(add, 3)
    await send(takeOut, 2)
    // Somebody else has added one of their own to it.
    await keep(NAME, ...(await tracksOf(NAME)), track())
    jobs = []
    for (const args of [add, takeOut]) {
      const { text, failed } = await call(args)
      expect([text.split(':')[0], failed]).toEqual([`"${NAME}", 3 recordings`, undefined])
    }
    expect(jobs).toEqual([])
  })

  it('is waited for to its end, whatever was done to the profile meanwhile', async () => {
    await done({ name: NAME, of: [SNOW] })
    const open = held()
    const args = { name: NAME, add: true, of: [ICE] }
    await call(args)
    jobs = []
    const waits = whole(args)
    // What it is about to do is undone right after it was done, before the call has heard of it.
    const { keep: write } = records
    records.keep = async (kind, name, record) => {
      records.keep = write
      await write(kind, name, record)
      await write(kind, name, { ...record, tracks: [track()] })
    }
    open()
    const { text, failed } = await waits
    expect([text.split(':')[0], failed]).toEqual([`"${NAME}", one recording`, undefined])
    expect(jobs).toEqual(['measure'])
  })

  it('says what of a call cannot be done now, where some of what it did was undone', async () => {
    await done({ name: NAME, of: [SNOW, THAW, ICE] })
    const send = unheard()
    const both = { name: NAME, forget: true, of: [SNOW, THAW] }
    await send(both, 1)
    await whole({ name: NAME, add: true, of: [SNOW] })
    const { text, failed } = await whole(both)
    expect(failed).toBe(true)
    expect(text).toMatch(
      /^Nothing was taken out of "quiet piano records", which is made of 2 recordings\./,
    )
    expect(text).toContain(`\n- ${THAW} ("Slow thaw") is not one of them\n`)
    expect(text).not.toContain(SNOW)

    // A profile that is there already is not made again.
    const first = { name: 'late', of: [SNOW, THAW] }
    await send(first, 2)
    await whole({ name: 'late', forget: true, of: [THAW] })
    const again = await whole(first)
    expect(again.failed).toBe(true)
    expect(again.text).toMatch(
      /^There is a profile "late" already, of one recording\. "add": true adds/,
    )
  })

  it('says by the name alone what went wrong, and then what is right can be sent', async () => {
    // It does so too where there is a profile already, to which something was to be added.
    for (const [more, right, said] of [
      [{}, SNOW, 'is kept'],
      [{ add: true }, THAW, 'is made of 2 recordings now'],
    ] as const) {
      const open = held()
      await call({ name: NAME, ...more, of: [right, HUSH] })
      open()
      const { text, failed } = await whole({ name: NAME })
      expect([text.split('\n')[0], failed]).toEqual([
        'Nothing was kept: 1 of the 2 recordings cannot be measured.',
        true,
      ])
      expect((await whole({ name: NAME, ...more, of: [right] })).text).toContain(said)
    }
  })

  it('says it to the same call too, where it was over before that came, and measures nothing again', async () => {
    const open = held()
    let isGone = false
    const openFile = (place: string): Promise<PlanarAudio> => {
      if (place !== THAW) return Promise.resolve(FILES[place])
      isGone = true
      return Promise.reject(new Error('The disk is gone.'))
    }
    host = { ...host, openFile }
    const args = { name: NAME, of: [SNOW, THAW] }
    await call(args)
    open()
    await vi.waitFor(() => expect(isGone).toBe(true), { timeout: 20_000 })
    expect(await refusal(args)).toContain(`\n- ${THAW} ("Slow thaw"): The disk is gone.\n`)
    expect(jobs).toEqual(['measure'])
  })

  it('is ended where the profile is to be forgotten, and keeps nothing', async () => {
    const open = held()
    await call({ name: NAME, of: [SNOW, THAW] })
    expect(await done({ name: NAME, forget: true })).toMatch(/ended/)
    open()
    host = { ...host, making: new Making(Infinity) }
    await done({ name: 'another', of: [SNOW] })
    expect(await names()).toEqual(['another'])
  })
})

describe('two calls at once', () => {
  /** Records on a slow disk: whoever reads and then writes has let others in between. */
  beforeEach(() => {
    const { get, keep: write } = records
    const later = () => new Promise((resolve) => setImmediate(resolve))
    records = {
      ...records,
      get: async (...its) => {
        const found = await get(...its)
        await later()
        return found
      },
      keep: async (...its) => {
        await later()
        return write(...its)
      },
    }
    host = { ...host, records }
  })

  it('for the same are measured once', async () => {
    const args = { name: NAME, of: [SNOW, THAW] }
    const answers = await Promise.all([call(args), call(args)])
    expect(answers[1]).toEqual(answers[0])
    expect(answers[0].failed).toBeUndefined()
    expect(jobs).toHaveLength(2)
  })

  it('that add to one lose nothing of each other', async () => {
    await keep(NAME, track())
    await Promise.all([SNOW, THAW, ICE].map((of) => done({ name: NAME, add: true, of: [of] })))
    expect(await tracksOf(NAME)).toHaveLength(4)
  })

  it('of which one forgets it leave nothing, though the other was about to keep more', async () => {
    await keep(NAME, track())
    const { get } = host.records ?? records
    const forgetting: Promise<string>[] = []
    let reads = 0
    // It is read as the call comes, and once more right before what was added is kept.
    records.get = (...its) => {
      reads += 1
      if (reads === 2) forgetting.push(done({ name: NAME, forget: true }))
      return get(...its)
    }
    await done({ name: NAME, add: true, of: [SNOW] })
    expect(await Promise.all(forgetting)).toEqual([expect.stringContaining('is forgotten')])
    expect(await names()).toEqual([])
  })

  it('that make one of the same name leave one of them, and the other is told', async () => {
    const answers = await Promise.all([SNOW, THAW].map((of) => call({ name: NAME, of: [of] })))
    expect(answers.map(({ failed = false }) => failed).sort()).toEqual([false, true])
    expect(answers.find(({ failed }) => failed)?.text).toContain('"add": true')
    expect(await tracksOf(NAME)).toHaveLength(1)
  })
})

describe('two programs that keep their profiles in one place', () => {
  /** Has the other one do what it is asked for while this one opens its first recording. */
  function meanwhile(args: JsonObject): void {
    const other = hostOf({ records, ...withFiles(FILES) })
    let theirs: Promise<ToolAnswer> | undefined
    const openFile = async (place: string): Promise<PlanarAudio> => {
      theirs ??= callTool(makeProfile, args, other)
      const { text, failed } = await theirs
      expect(failed, text).toBeUndefined()
      return FILES[place]
    }
    host = { ...host, openFile }
  }

  it('leave the first of two that they make of the same name, and the other is told', async () => {
    meanwhile({ name: NAME, of: [SNOW, ICE] })
    const text = await refusal({ name: NAME, of: [THAW] })
    expect(text).toMatch(/^There is a profile "quiet piano records" already, of 2 recordings\. /)
    const rows = [rowOf(await wholeOf(SNOW)), rowOf(await wholeOf(ICE))]
    expect(await tracksOf(NAME)).toEqual(rows)
  })

  it('take nothing out of one that is gone by then, and say that it is', async () => {
    await done({ name: NAME, of: [SNOW, THAW] })
    meanwhile({ name: NAME, forget: true })
    const text = await refusal({ name: NAME, forget: true, of: [SNOW] })
    expect(text).toBe('There is no profile "quiet piano records" any more.')
    expect(await names()).toEqual([])
  })
})
