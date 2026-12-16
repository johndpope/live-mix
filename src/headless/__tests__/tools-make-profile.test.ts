// The tool that measures recordings a person names: what is kept of them and
// what is not, how one is added to, listed and forgotten, and what becomes of a
// call that names something which cannot be measured, or takes long.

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
  expect(shown).toHaveLength(4)
  const [make, add, forget, list] = shown as JsonObject[]
  await done(make)
  await done(add)
  expect(await done(list)).toContain('"quiet piano records", 3 recordings: ')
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
    expect(text).toContain(`{"profile":"${NAME}"}`)
    expect(text).toContain('is kept: what 2 recordings measure, and not whose they are.\n')
    expect(text).toContain(`{"name":"${NAME}","add":true,"of":["…"]} adds some.`)
    expect(await done({ name: 'one alone', of: [SNOW] })).toContain(
      '"one alone" is kept: what one recording measures, and not whose it is.\n',
    )
  })

  it('takes a sound of the library as well, and what was made here by the report it has', async () => {
    const library = libraryOf({ '/music': [filed('Loops/Rain.wav', played(4))] })
    const { report, ...work } = workOf('Harbour at six')
    const whole = { ...report.whole, loudness: -14, range: 6, width: -9, peak: -1 }
    const its = { ...whole, balance: [1, 2, 3, 4, 5, 6, 7] }
    host = { ...host, library }
    await host.works.keep({ ...work, report: { ...report, whole: its } }, [played(5)])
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

  it.each([
    ['', /"name" is/],
    ['   ', /"name" is/],
    ['None', /"none" .*even mix/i],
    ['x'.repeat(49), /48/],
  ])('is not called %j', async (name, said) => {
    expect(await refusal({ name, of: [SNOW] })).toMatch(said)
    expect([opened, await names()]).toEqual([[], []])
  })
})

// --- One that is there ----------------------------------------------------------------------------

describe('a profile that is there', () => {
  it('is told with what a piece beside it can lie between', async () => {
    await keep(
      NAME,
      ...[track(), track({ loudness: -20, width: null }), track({ range: null, width: -17 })],
    )
    await keep('loud guitars', track({ loudness: -9, overLoudness: 8, range: 3 }))
    const quiet =
      '"quiet piano records", 3 recordings: loudness -21.5 to -14.5 LUFS, peaks over loudness 12.5 to 15.5 dB, range 2.3 to 7.7 LU, sides up to -10 dB beside the middle, and beside an even mix sub -3 to 3, bass -1 to 5, low mids -3 to 3, mids -3 to 3, upper mids -3 to 3, highs -6 to 0, air -9 to -3 dB'
    const loud =
      '"loud guitars", one recording: loudness -12 to -6 LUFS, peaks over loudness 5 to 11 dB, range up to 7 LU, sides -20 to -8 dB beside the middle, and beside an even mix sub -6 to 6, bass -4 to 8, low mids -6 to 6, mids -6 to 6, upper mids -6 to 6, highs -9 to 3, air -12 to 0 dB'
    const lines = (await done({})).split('\n')
    expect(lines[0]).toMatch(/^2 profiles .*"profile".*make_music/)
    expect(lines.slice(1)).toEqual([`- ${loud}`, `- ${quiet}`])
    expect(await done({ name: NAME })).toContain(quiet)
    expect(await done({ name: NAME })).not.toContain('guitars')
    expect((await call({})).data).toMatchObject({
      profiles: [
        { name: 'loud guitars', recordings: 1, spans: { loudness: [-12, -6] } },
        { name: NAME, recordings: 3, spans: { loudness: [-21.5, -14.5], sides: [null, -10] } },
      ],
    })
  })

  it('is held to the same that a report is read beside', async () => {
    const text = await done({ name: NAME, of: [SNOW, THAW, ICE] })
    const [, low, high] = /loudness ([-\d.]+) to ([-\d.]+) LUFS/.exec(text) ?? []
    const known = await Promise.all([SNOW, THAW, ICE].map(wholeOf))
    const loudness = known.map((whole) => whole.loudness ?? NaN)
    // Around three recordings there is half of the room that one has.
    expect([Number(low), Number(high)]).toEqual([
      ...[
        Number((Math.min(...loudness) - 1.5).toFixed(1)),
        Number((Math.max(...loudness) + 1.5).toFixed(1)),
      ],
    ])
  })

  it('is not written over: a call that would is told how it is added to', async () => {
    await keep(NAME, track(), track({ loudness: -20 }))
    const text = await refusal({ name: NAME, of: [SNOW] })
    expect(text).toMatch(/"quiet piano records".* 2 recordings/)
    expect(text).toContain('"add": true')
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

  it('asks for more until there are three of them, however many came last', async () => {
    await keep(NAME, track())
    expect(await done({ name: NAME, add: true, of: [SNOW] })).toContain('adds some')
    expect(await done({ name: NAME, add: true, of: [THAW] })).not.toContain('adds some')
  })

  it('is forgotten alone', async () => {
    for (const name of ['quiet piano', NAME, 'loud guitars']) await keep(name, track())
    expect(await done({ name: 'quiet piano', forget: true })).toContain(
      '"quiet piano" is forgotten',
    )
    expect(await names()).toEqual(['loud guitars', NAME])
  })

  it('is neither added to, told nor forgotten where its name is another', async () => {
    await keep('loud guitars', track())
    await keep(NAME, track())
    const calls: readonly JsonObject[] = [{ add: true, of: [SNOW] }, { forget: true }, {}]
    for (const args of calls) {
      const text = await refusal({ name: 'quiet pianos', ...args })
      expect(text).toContain('no profile "quiet pianos"')
      // The one that was most likely meant comes first.
      expect(text).toContain('"quiet piano records" and "loud guitars"')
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
  expect(text).toContain('No profile')
  expect(text).toMatch(/\{"name":.*"of":\[/)
  expect(await refusal({ name: NAME })).toContain('None was made yet')
})

it('names eight of many where one is not there, and counts the rest', async () => {
  for (let number = 10; number < 22; number++) await keep(`music ${number}`, track())
  const text = await refusal({ name: NAME })
  expect(text.match(/"music \d+"/g)).toHaveLength(8)
  expect(text).toContain(' and 4 more. ')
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
  [{ name: NAME, forget: true, of: [SNOW] }, /"forget"/],
  [{ name: NAME, forget: true, add: true }, /"forget"/],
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
      expect(await refusal({ name: NAME, ...args })).toBe(
        `${waits}, and then "add": true adds to it. Another name makes another one.`,
      )
    }
    expect(await done({})).toBe(`No profile is kept yet.\n- ${waits}.`)
    // Whoever asks for another one hears of it as well.
    expect(await refusal({ name: 'loud guitars' })).toBe(
      `There is no profile "loud guitars". None was made yet. ${waits}. With "of" one is made.`,
    )
    await keep('loud guitars', track())
    expect((await done({})).split('\n').slice(1)).toEqual([
      expect.stringMatching(/^- "loud guitars", one recording: /),
      `- ${waits}.`,
    ])
    const beside: readonly ToolAnswer[] = [
      await callTool(measureAudio, { of: ICE, profile: NAME }, host),
      await callTool(makeMusic, { piece: {}, profile: NAME }, host),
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
