// The tool that measures what is there already: something that was made, a
// sound of the library or a file, whole or a stretch of it, alone or beside
// another.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { dying, noise, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { type SearchHit } from '../../library/search'
import { inline, type Workers } from '../jobs'
import { eased } from '../listening/line-up'
import { type GameReport, type PieceReport, type Report, reportSound, reportText } from '../report'
import { trackOf } from '../report/profile'
import { soundFinder } from '../tools/finder'
import { type FileRun, type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { profileRecord } from '../tools/profiles'
import { memoryRecords, recordOf, type Records } from '../tools/records'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { type Work, type Works } from '../tools/works'
import { say } from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

// The pieces that it says to make are made.
vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const alone = (...channels: Float32Array[]): PlanarAudio => ({ channels, sampleRate: RATE })
/** A tone as strong as this at its peaks, which stops while it sounds. */
const steady = (seconds: number, peak = 0.5, hz = 330): PlanarAudio =>
  alone(tone(seconds, hz, [[1, peak]]))
/** A hit that rings out, and another one for each number. */
const hit = (seconds: number, number = 1): PlanarAudio =>
  alone(shaped(noise(seconds, 0.5, number), dying(seconds)))

const PNG = [137, 80, 78, 71]

/** The jobs that were done, by name, and the files that were opened, since the test began. */
let jobs: string[]
let opened: string[]
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

beforeEach(() => {
  jobs = []
  opened = []
  host = hostOf({ workers: counting })
})

/** A host that has these files at these places. */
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

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(measureAudio, args, host, run)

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

/** What a program is given: the report, and what the sound is found again by. */
async function given(args: JsonObject): Promise<{ name: string; report: Report }> {
  const { text, data } = await call(args)
  expect(data, text).toBeDefined()
  return data as unknown as { name: string; report: Report }
}

/** What is measured of a sound by itself. */
const measured = async (title: string, audio: PlanarAudio, round = false): Promise<Report> =>
  (await reportSound(title, { audio, round })).report

const problemsIn = async (args: JsonObject): Promise<string[]> =>
  (await given(args)).report.problems.map(({ code }) => code)

/** Keeps sounds as the variations of something that was made, with the report on the first. */
async function made(title: string, takes: readonly PlanarAudio[], loop = false): Promise<void> {
  const work = workOf(title, 1, 'sound')
  const report = await measured(title, takes[0], loop)
  await host.works.keep({ ...work, document: { ...work.document, loop }, report }, takes)
}

/** A piece with two parts, the bass this much louder than it is as a rule. */
function pieceOf(title: string, { louder = 0, loop = false } = {}): Work {
  const work = workOf(title)
  const part = {
    ...{ sound: 'felt-piano', role: 'chords' as const, level: 0 },
    ...{ notes: 4, bars: 1, different: 1, heard: 5 },
  }
  const piece: PieceReport = {
    ...{ bars: 1, tempo: [90, 90], key: null, loop, limited: 0, sections: [] },
    ...{ asked: { loudness: -16, peak: -1 }, outside: [], rubbing: [] },
    parts: [
      { ...part, name: 'keys', loudness: -20 },
      { ...part, name: 'bass', loudness: -24 + louder },
    ],
  }
  return { ...work, report: { ...work.report, piece } }
}

// --- What it is learned from -------------------------------------------------------------------

describe('what a model is told of measure_audio', () => {
  /** The JSON that stands alone on a line of its description. */
  const examples = measureAudio.description
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as JsonObject)

  it('shows calls that are answered where there is what they name', async () => {
    await made('Harbour at six', [steady(1)])
    await made('Harbour at six', [steady(60)])
    host = { ...host, ...withFiles({ '~/Music/reference.wav': steady(2) }) }
    expect(examples).toHaveLength(2)
    for (const args of examples) expect(await done(args)).toMatch(/^This is harbour-at-six@2\b/)
  })
})

// --- What can be named --------------------------------------------------------------------------

describe('what is measured', () => {
  const kick = hit(0.4, 5)
  // Each at the note it is named for, as files have to be that are one instrument together.
  const cello = Object.entries({ C3: 48, E3: 52, G3: 55, C4: 60, E4: 64 }).map(([note, key]) =>
    filed(`Cello/Cello ${note}.wav`, steady(0.5, 0.5, 440 * 2 ** ((key - 69) / 12))),
  )
  const library = libraryOf({
    '/music': [
      filed('Drums/Kick 01.wav', kick),
      filed('Beats/Dry Beat Loop 120 BPM.wav', steady(2)),
      listed('Gone/Kick 09.wav', { number: 3 }),
      ...cello,
      ...['C1', 'D1', 'E1', 'F1'].map((key, at) =>
        filed(`Kit/Snares ${key}.wav`, hit(0.3, 10 + at)),
      ),
    ],
  })
  const ofKick = filed('', kick).found.id

  it('is a variation of something that was made', async () => {
    const takes = [hit(0.5, 1), hit(0.6, 2), hit(0.7, 3)]
    await made('Footstep', [hit(0.3)])
    await made('Footstep', takes)
    const text = await done({ of: 'footstep@2-3' })
    expect(text).toMatch(/^This is footstep@2-3 \("Footstep"\), a sound that was made here\.\n/)
    expect(text).toMatch(/\nThis was measured, and nobody has heard it\. [^\n]*$/)
    expect(await given({ of: 'footstep@2-3' })).toEqual({
      name: 'footstep@2-3',
      report: await measured('Footstep', takes[2]),
    })
    // Where nothing says which, a stretch is one of the first variation of the newest version.
    const rest = alone(takes[0].channels[0].slice(0.1 * RATE))
    expect(await given({ of: 'footstep', from: 0.1 })).toEqual({
      name: 'footstep@2-1',
      report: await measured('Footstep', eased(rest, 0.005, { start: true, end: false })),
    })
  })

  it('is a sound of the library as it is now, by its id or its whole name', async () => {
    const late = libraryOf({ '/music': [filed('Drums/Kick 01.wav', kick)] }, [])
    const refresh = async (): Promise<void> => void (await late.add('/music'))
    host = { ...host, library: { ...late, refresh } }
    // An answer writes its name after its id, with brackets or without.
    const written = [`${ofKick} ("Kick 01")`, `${ofKick} "Kick 01"`]
    for (const of of [ofKick, 'kick 01', 'Drums/Kick 01.wav', ...written]) {
      expect(await done({ of })).toMatch(
        new RegExp(`^This is ${ofKick} \\("Kick 01"\\), a sound of the library\\.\n`),
      )
      const report = await measured('Kick 01', kick)
      expect(await given({ of })).toEqual({ name: ofKick, report })
    }
  })

  it('is a file, by its place', async () => {
    const own = hit(0.5, 6)
    const places = ['~/Takes/Door 2', '/Takes/Door 2', '../Door 2', 'C:\\Takes\\Door 2']
    const files = Object.fromEntries(places.map((place) => [place, own]))
    host = { ...host, library, ...withFiles({ ...files, './kick.wav': kick }) }
    const report = await measured('Door 2', own)
    for (const place of places) {
      expect(await done({ of: ` ${place} ` })).toContain(`This is ${place} ("Door 2"), a file.\n`)
      expect(await given({ of: place })).toEqual({ name: place, report })
    }
    // One that the library has as well is told of by its id, which finds it wherever it goes.
    expect(await done({ of: './kick.wav' })).toContain(
      `\n"./kick.wav" is in the library, as ${ofKick}.\n`,
    )
  })

  it('is a file as it was recorded, where a part would hold its note', async () => {
    const own = steady(3)
    // By a place, or by a name alone where the program was started beside it.
    for (const place of ['~/Takes/Held E', 'Held E.wav']) {
      const { found } = filed(place, own)
      const facts = { loop: { startFrame: RATE, endFrame: 2 * RATE } }
      const hearFile = () => Promise.resolve({ ...found, header: { ...found.header, facts } })
      const its = { ...host, ...withFiles({ [place]: own }), hearFile }
      const { data } = await callTool(measureAudio, { of: place }, its)
      expect(data).toEqual({ name: place, report: await measured('Held E', own) })
    }
  })

  it('is what was made, where a sound of the library is called the same', async () => {
    host = { ...host, library }
    await made('Kick 01', [hit(0.3)])
    expect((await given({ of: 'kick 01' })).name).toBe('kick-01@1')
    // A version there is none of can still be how a sound is called, and so can a draft.
    host = { ...host, library: libraryOf({ '/music': [filed('Hit@120.wav', kick)] }) }
    expect((await given({ of: 'hit@120' })).name).toBe(ofKick)
    await host.works.draft({ kind: 'sound', title: 'Hit 120', document: {} })
    expect((await given({ of: 'Hit 120' })).name).toBe(ofKick)
    // It is that also beside the versions there are of something with the rest of its name.
    for (const number of [2, 3]) await made('Hit', [hit(0.3, number)])
    expect((await given({ of: 'hit@120' })).name).toBe(ofKick)
    expect((await given({ of: 'hit@2' })).name).toBe('hit@2')
  })

  it('is told of by which one was taken, where several are called so', async () => {
    const clap = (number: number): PlanarAudio => hit(0.3, number)
    const disk = { '/music': [filed('One/Clap.wav', clap(2)), filed('Two/Clap.wav', clap(3))] }
    host = { ...host, library: libraryOf(disk) }
    expect(await done({ of: 'Clap' })).toContain('\n2 sounds are called "Clap", and the one in ')
  })

  it('is of several with one name the one that a piece plays, and none that was rejected', async () => {
    const claps = [1, 2, 3].map((number) => filed(`Set ${number}/Clap.wav`, hit(0.3, number)))
    host = { ...host, library: libraryOf({ '/music': claps }) }
    for (const others of [1, 2]) {
      const { name } = await given({ of: 'Clap' })
      expect(await soundFinder(host).find('Clap')).toMatchObject({ sound: { id: name } })
      await say(host, { reject: [name] })
      expect((await given({ of: 'Clap' })).name).not.toBe(name)
      expect(await done({ of: 'Clap' })).toContain(
        `${others} more ${others === 1 ? 'was' : 'were'} rejected`,
      )
    }
  })

  it('has no end that could be cut, where it goes round', async () => {
    host = { ...host, library, ...withFiles({ './Dry Beat Loop 90 BPM.wav': steady(8 / 3) }) }
    for (const [of, id] of [
      ['dry beat loop 120 bpm', filed('', steady(2)).found.id],
      ['./Dry Beat Loop 90 BPM.wav', './Dry Beat Loop 90 BPM.wav'],
    ]) {
      const text = await done({ of })
      expect(text).toContain(`\n${id} was measured as one that goes round.\n`)
      expect(await done({ of, from: 0, to: 60 })).toBe(text)
      expect(await problemsIn({ of }), of).toEqual([])
    }
    await made('Hum', [steady(1), steady(1)], true)
    expect(await problemsIn({ of: 'hum@1-2' })).toEqual([])
    await made('Hum', [steady(1), steady(1)])
    expect(await problemsIn({ of: 'hum@2-2' })).toEqual(['cut_ending'])
    // A piece lets a recording of rain go on. One that gets heavier was not made to go round.
    const rain = alone(shaped(noise(6, 1, 4), (sec) => 0.02 + 0.05 * sec))
    host = { ...host, library: libraryOf({ '/music': [filed('Places/Rain.wav', rain)] }) }
    expect(await problemsIn({ of: 'Rain' })).toEqual(['cut_ending'])
  })

  it('is the first two channels of one that has more', async () => {
    const six = alone(...[1, 2, 3, 4, 5, 6].map((number) => hit(0.5, number).channels[0]))
    host = { ...host, ...withFiles({ './Street.wav': six }) }
    expect(await done({ of: './Street.wav' })).toContain(
      '\n./Street.wav has 6 channels, and the first two were measured.\n',
    )
    const [left, right] = six.channels
    expect((await given({ of: './Street.wav' })).report).toEqual(
      await measured('Street', alone(left, right)),
    )
  })

  it('is told which of its channels it is in, where the two that are measured are silent', async () => {
    const {
      channels: [sound],
    } = hit(0.5, 1)
    const none = new Float32Array(sound.length)
    const files = {
      './Third.wav': alone(none, none, sound, none, none, none),
      './Last.wav': alone(none, none, sound, sound),
      './Empty.wav': alone(none, none, none),
    }
    host = { ...host, ...withFiles(files) }
    const channels = async (of: string) =>
      (await done({ of })).split('\n').find((line) => line.includes(' channels, '))
    expect(await channels('./Third.wav')).toBe(
      './Third.wav has 6 channels, and the first two were measured. They are silent, and its sound is in channel 3.',
    )
    expect(await channels('./Last.wav')).toMatch(/ and its sound is in channels 3 and 4\.$/)
    expect(await channels('./Empty.wav')).toMatch(/ and the first two were measured\.$/)
  })

  it('is no instrument, and is told of a piece that plays it', async () => {
    host = { ...host, library }
    // A recording of it can be measured as it is.
    const [id = ''] = /lib:\w+(?= \("Cello)/.exec(await refusal({ of: 'Cello' })) ?? []
    expect(await done({ of: id })).toMatch(/^This is lib:\w+ \("Cello [CEG]\d"\)/)
    for (const of of ['Cello', 'Snares', 'mallets', 'drum-kit']) {
      const text = await refusal({ of })
      expect(text).toContain(`"${of}" is an instrument, and has no sound of its own until it is`)
      const [example = '{}'] = /\{"piece".*\}/.exec(text) ?? []
      const answer = await callTool(makeMusic, JSON.parse(example) as JsonObject, host)
      expect(answer.data, answer.text).toBeDefined()
      // It is heard. A kit has a drum on some of its keys and nothing on the others.
      const { report } = answer.data as unknown as { report: Report }
      expect(report.whole.loudness, of).not.toBeNull()
    }
  })

  it('is told of a recording that an instrument plays, and of none that was rejected', async () => {
    host = { ...host, library: libraryOf({ '/music': cello }) }
    const offered = async (): Promise<string> =>
      /One of its recordings is (lib:\w+) \("Cello/.exec(await refusal({ of: 'Cello' }))?.[1] ?? ''
    const first = await offered()
    expect(await done({ of: first })).toContain(`This is ${first} (`)
    await say(host, { reject: [first] })
    expect(await offered()).toMatch(/^lib:/)
    expect(await offered()).not.toBe(first)
  })

  it('is no recipe, and is told what makes one', async () => {
    const text = await refusal({ of: 'door-close' })
    expect(text).toContain('"door-close" is a recipe')
    expect(text).toContain('make_sound makes it with {"from":"door-close"}')
    expect(await refusal({ of: 'door-close@2' })).toBe(text)
  })

  it('is no draft, which was not made', async () => {
    await host.works.draft({ kind: 'sound', title: 'Gate', document: { title: 'Gate' } })
    for (const of of ['gate', 'gate@draft']) {
      expect(await refusal({ of })).toContain('of: "gate@draft" has no sound')
    }
  })

  it.each([
    [2, 2],
    [5, 3],
  ])(
    'is told each sound of the library that has the nearest name, up to three: of %i',
    async (count, most) => {
      const files = Array.from({ length: count }, (_, index) =>
        listed(`Vol. ${index + 1}/Clap!.wav`, { number: index + 1 }),
      )
      host = { ...host, library: libraryOf({ '/home/me/Packs': files }) }
      const near = (await refusal({ of: 'clapp' })).split(' Nearest: ')[1]
      const told = files.slice(0, most).map(({ found }) => `${found.id} ("Clap!")`)
      expect(near).toBe(`${told.join(', ')}.`)
    },
  )

  it('is told the nearest names of what was made and of the library, where it is neither', async () => {
    await made('Kick', [hit(0.3)])
    expect(await refusal({ of: 'kik' })).toBe('of: There is nothing named "kik". Nearest: kick.')
    // One whose file is not there now could not be measured either.
    const search: ToolLibrary['search'] = async (query) => {
      const { hits, ...rest } = await library.search(query)
      const isAway = ({ entry }: SearchHit): boolean => entry.name === 'Kick 09'
      return { ...rest, hits: hits.map((each) => ({ ...each, away: isAway(each) })) }
    }
    host = { ...host, library: { ...library, search } }
    const text = await refusal({ of: 'kick 1' })
    expect(text).toMatch(/^of: There is nothing named "kick 1"\. .*find_sounds/)
    expect(text.endsWith(` Nearest: kick, ${ofKick} ("Kick 01").`), text).toBe(true)
    // Where nothing is, it is told what was made.
    expect(await refusal({ of: 'blorptangle' })).toMatch(/ by words\. There is: kick\.$/)
    expect(await refusal({ of: 'kick@7' })).toBe(
      'of: "kick" has no version 7. It has version 1. Nearest: kick@1.',
    )
    // One that nothing was made under can be meant for a sound of the library.
    expect(await refusal({ of: 'kick 1@2' })).toBe(
      `of: There is nothing named "kick 1@2". No sound of the library is called so either, and find_sounds finds one by words. Nearest: kick, ${ofKick} ("Kick 01").`,
    )
    // An instrument is left out, though "Cello" is as near: it has no sound of its own.
    expect(await refusal({ of: 'cello c' })).toMatch(
      / Nearest: (?:lib:\w+ \("Cello C\d"\), ){2}lib:\w+ \("Cello [EG]\d"\)\.$/,
    )
    // All of the library is looked through, which is more than a search answers with by itself.
    const { hits } = await search({ type: 'sound', limit: Infinity })
    const there = hits.filter(({ away }) => !away).map(({ entry }) => entry)
    expect(there).toHaveLength(11)
    for (const { id, name } of there) {
      expect(await refusal({ of: name.slice(0, -1) }), name).toContain(id)
    }
  })

  it('is refused where it is not there', async () => {
    expect(await refusal({ of: ofKick })).toContain(`${ofKick} is the id of a sound in a library`)
    expect(await refusal({ of: './a.wav' })).toContain('no files are read here')
    host = { ...host, library, ...withFiles({}) }
    for (const [of, said] of [
      ['Kick 09', 'of: "Kick 09" is not where it was.'],
      ['./a.wav', 'of: There is no file at "./a.wav".'],
      ['a.wav', 'of: There is no file at "a.wav".'],
    ]) {
      expect(await refusal({ of })).toBe(said)
    }
    expect(await refusal({ of: 'lib:aaaaaaaaaaaa' })).toBe(
      'of: the library has nothing with the id lib:aaaaaaaaaaaa. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again.',
    )
  })

  it('is found before any of it is read, and of two names both are told that lead nowhere', async () => {
    host = { ...host, ...withFiles({ './a.wav': hit(0.3) }) }
    expect(await refusal({ of: './a.wav', against: 'nowhere' })).toMatch(/^against: .*"nowhere"/)
    expect(await refusal({ of: 'neither', against: './b.wav' })).toMatch(
      /^of: .*"neither".*\nagainst: .*"\.\/b\.wav"/,
    )
    expect(opened).toEqual([])
    expect(jobs).toEqual([])
  })
})

// --- What has its report already ---------------------------------------------------------------

describe('what was made, and is named whole', () => {
  it('is answered with the report and the picture it has, and nothing is measured', async () => {
    const png = Uint8Array.of(...PNG)
    await host.works.keep(workOf('Harbour at six'), [hit(0.4)], png)
    await host.works.keep(workOf('Footstep', 1, 'sound'), [hit(0.3), hit(0.3, 2)], png)
    for (const [of, name, what] of [
      ['harbour-at-six', 'harbour-at-six@1', '("Harbour at six"), a piece'],
      // One that is the only one is all there is of it.
      ['harbour-at-six@1-1', 'harbour-at-six@1', '("Harbour at six"), a piece'],
      ['footstep@1', 'footstep@1', '("Footstep"), a sound'],
    ]) {
      const { text, data, pictures, failed } = await call({ of, picture: true })
      expect(failed).toBeUndefined()
      expect(text).toContain(`This is ${name} ${what} that was made here.\n`)
      // It can still be changed, as when it was made.
      expect(text).toMatch(/\nThis was measured, and nobody has heard it\. .*$/)
      const found = await host.works.open(name)
      expect(data).toEqual({ name, report: 'work' in found && found.work.report })
      expect(pictures?.map((each) => [...each])).toEqual([PNG])
      expect((await call({ of })).pictures).toBeUndefined()
      // From its start to its end, or to what would be after it, is all of it.
      for (const to of [0.01, 60]) expect((await call({ of, from: 0, to })).data).toEqual(data)
    }
    expect(await done({ of: 'footstep' })).toContain('2 variations, footstep@1-1 to footstep@1-2')
    expect(jobs).toEqual([])
  })

  it('says whose report that is, where another live-mix has measured it', async () => {
    const older =
      /\nIts report is that of live-mix 1\.2\.0, and this is 1\.3\.0: \{"from":"footstep@1","change":\{\}\} makes it anew, with what is known today\.\n/
    await host.works.keep({ ...workOf('Footstep', 1, 'sound'), liveMix: '1.2.0' }, [hit(0.3)])
    host = { ...host, liveMix: '1.2.0' }
    expect(await done({ of: 'footstep' })).not.toMatch(older)
    host = { ...host, liveMix: '1.3.0' }
    expect(await done({ of: 'footstep' })).toMatch(older)
    // A stretch is measured now, by this one.
    expect(await done({ of: 'footstep', from: 0.1 })).not.toMatch(older)
  })

  /** The same works, each of them with files in a folder. */
  const inFolder = (works: Works): Works => ({
    ...works,
    open: async (text) => {
      const found = await works.open(text)
      if (!('work' in found)) return found
      const file = `/music/${found.work.name}`
      const files = { audio: [`${file}.wav`], document: `${file}.json` }
      return { work: { ...found.work, files } }
    },
  })

  it('is told of by its files, and a sound that it is set beside is not', async () => {
    const { works } = host
    await works.keep(workOf('Rain', 1, 'sound'), [hit(0.3), hit(0.3, 2)])
    await works.keep(workOf('Rain', 2, 'sound'), [hit(0.3), hit(0.3, 2)])
    host = { ...host, works: inFolder(works) }
    const { text, data } = await call({ of: 'rain@2', against: 'rain@1' })
    expect(text.match(/^file: .*$/gm)).toEqual(['file: /music/rain@2.wav'])
    expect(text).toContain('It has 2 variations, rain@1-1 to rain@1-2.')
    expect(data).toMatchObject({ files: { audio: ['/music/rain@2.wav'] } })
  })

  it('says where the rest of its report can be read, which is beside its file where it has one', async () => {
    const { report, ...rain } = workOf('Rain', 1, 'sound')
    const codes = ['dry', 'clean', 'narrow', 'dark'] as const
    const remarks = codes.map((code) => ({ code, said: `it is ${code}` }))
    await host.works.keep({ ...rain, report: { ...report, remarks } }, [hit(0.3)])
    const rest = async (): Promise<string | undefined> =>
      /^- and 1 more.*/m.exec(await done({ of: 'rain' }))?.[0]
    expect(await rest()).toBe('- and 1 more in the report: dark')
    host = { ...host, works: inFolder(host.works) }
    expect(await rest()).toBe(
      '- and 1 more, whole under "report" in the .json beside its file: dark',
    )
  })

  it('says what nobody looked at in it, whichever version it is', async () => {
    const lineOf = async (args: JsonObject): Promise<string | undefined> =>
      /^Nobody looked at .*/m.exec(await done(args))?.[0]
    const wide = alone(noise(1, 0.3), noise(1, 0.3, 2))
    await made('Rain', [steady(1), wide])
    await made('Wind', [wide])
    // What one speaker leaves of a sound is measured, of one variation and of a stretch as well.
    const seen: readonly JsonObject[] = [
      { of: 'wind' },
      { of: 'rain' },
      { of: 'rain@1-2' },
      { of: 'wind', to: 0.5 },
    ]
    for (const args of seen) expect(await lineOf(args)).toBeUndefined()

    const night = pieceOf('Night')
    const unseen = [{ code: 'timing' }, { code: 'one_speaker' }] as const
    const { name: from } = await host.works.keep(night, [wide])
    await host.works.keep({ ...night, from, report: { ...night.report, unseen } }, [wide])
    const all = 'Nobody looked at its timing or its parts in mono.'
    expect(await lineOf({ of: 'night@2' })).toBe(all)
    expect(await lineOf({ of: 'night@2', against: from })).toBe(all)
    // Nobody looked at more in a stretch of a piece. Of one from before that was kept nothing is known.
    expect(await lineOf({ of: 'night@2', from: 0.2, to: 0.7 })).toBe(all)
    expect(await lineOf({ of: from, from: 0.2 })).toBeUndefined()
    // Of a file nobody knows as much, and its last line says so.
    host = { ...host, ...withFiles({ './door.wav': wide }) }
    const text = await done({ of: './door.wav' })
    expect(text.match(/looked at/g)).toEqual(['looked at'])
  })
})

// --- A stretch ----------------------------------------------------------------------------------

describe('a stretch of a sound', () => {
  /** Three seconds, the one in the middle four times as strong as the others. */
  const swell = alone(shaped(tone(3, 330, [[1, 1]]), (sec) => (sec >= 1 && sec < 2 ? 0.8 : 0.2)))

  beforeEach(() => made('Swell', [swell]))

  /** What is measured of a part of the swell, from one sample to another: it is let in and out in five milliseconds where it is cut. */
  const partOf = (from: number, to: number, seconds = 0.005): PlanarAudio =>
    eased(alone(swell.channels[0].slice(from, to)), seconds, { start: true, end: to < 3 * RATE })

  it('is cut out, let in and out in no time, and is all that is measured', async () => {
    const text = await done({ of: 'swell', from: 1, to: 2 })
    expect(text).toContain(
      'This is swell@1 ("Swell"), a sound that was made here, from 1 s to 2 s.\n',
    )
    expect(text).toContain('\nThe times below are counted from 1 s of it.\n')
    expect(await given({ of: 'swell', from: 1, to: 2 })).toEqual({
      name: 'swell@1',
      report: { ...(await measured('Swell', partOf(RATE, 2 * RATE))), problems: [] },
    })
    // Without an end it goes on to that of the sound, and an end after that one is the same.
    const rest = partOf(RATE, 3 * RATE)
    for (const to of [undefined, 60]) {
      const args = { of: 'swell', from: 1, ...(to !== undefined && { to }) }
      expect((await given(args)).report).toEqual(await measured('Swell', rest))
      expect(await done(args)).toContain(', from 1 s to 3 s.\n')
    }
  })

  it('has as little over 4 kHz as the sound has there, since a step at either end would count as that', async () => {
    // A low tone, and very little noise over it.
    const [low, floor] = [tone(6, 110), noise(6, 0.0003)]
    const drone = shaped(
      low.map((x, i) => x + floor[i]),
      (sec) => Math.min(1, sec, 6 - sec),
    )
    await made('Drone', [alone(drone)])
    const overIt = async (args: JsonObject): Promise<number[]> =>
      (await given({ of: 'drone', ...args })).report.whole.balance.slice(-2).map(Number)
    const whole = await overIt({})
    // Each is cut where the wave is far from nothing.
    const cuts: JsonObject[] = [{ from: 1.502, to: 4.502 }, { from: 1.502 }, { to: 4.502 }]
    for (const stretch of cuts) {
      for (const [index, its] of (await overIt(stretch)).entries()) {
        expect(Math.abs(its - whole[index]), JSON.stringify(stretch)).toBeLessThan(3)
      }
    }
  })

  it('that stops while it sounds is no fault of the sound, and one that stops with it is', async () => {
    expect(await problemsIn({ of: 'swell', to: 1.5 })).toEqual([])
    expect(await problemsIn({ of: 'swell', from: 1.5 })).toEqual(['cut_ending'])
    // What else is wrong with a stretch is told.
    const gap = shaped(tone(3, 330), (sec) => (sec >= 1 && sec < 2 ? 0 : 0.5))
    await made('Gap', [alone(gap)])
    expect(await problemsIn({ of: 'gap', from: 1, to: 2 })).toEqual(['silent'])
    // What goes round has no end that it could stop with.
    const library = libraryOf({ '/music': [filed('Beat Loop 120 BPM.wav', steady(2))] })
    host = { ...host, library }
    await host.works.keep(pieceOf('Night'), [steady(2)])
    await host.works.keep(pieceOf('Day', { loop: true }), [steady(2)])
    expect(await problemsIn({ of: 'beat loop 120 bpm', from: 1 })).toEqual([])
    expect(await done({ of: 'beat loop 120 bpm', from: 1 })).not.toContain('goes round')
    expect(await problemsIn({ of: 'day', from: 1 })).toEqual([])
    expect(await problemsIn({ of: 'night', from: 1 })).toEqual(['cut_ending'])
    // Nor did a stretch come near to that for being over before the sound had died away.
    const falls = shaped(tone(3, 330), (sec) => 0.5 * 10 ** ((-32.5 * sec) / 1.5 / 20))
    await made('Falls', [alone(falls), alone(falls.slice(0, 1.5 * RATE))])
    const near = async (args: JsonObject): Promise<string[] | undefined> =>
      (await given(args)).report.close?.map(({ code }) => code)
    expect(await near({ of: 'falls@1-1', to: 1.5 })).toEqual([])
    expect(await near({ of: 'falls@1-2' })).toEqual(['cut_ending'])
  })

  it('that does not die away is no fault of the sound either, and one that ends with it is', async () => {
    const heard = shaped(tone(13, 330), (sec) => 0.5 * Math.min(1, (13 - sec) / 0.02))
    await made('Hum', [alone(heard)])
    const remarksIn = async (args: JsonObject): Promise<string[]> =>
      (await given(args)).report.remarks.map(({ code }) => code)
    expect(await remarksIn({ of: 'hum' })).toEqual(['sudden_end'])
    expect(await remarksIn({ of: 'hum', from: 2 })).toEqual(['sudden_end'])
    expect(await remarksIn({ of: 'hum', to: 12 })).toEqual([])
    // Whoever looks at the end alone is told of it as well. Of one that is short nothing is said, whole or not.
    expect(await remarksIn({ of: 'hum', from: 9 })).toEqual(['sudden_end'])
    await made('Buzz', [alone(shaped(tone(8, 330), (sec) => 0.5 * Math.min(1, (8 - sec) / 0.02)))])
    expect(await remarksIn({ of: 'buzz' })).toEqual([])
    expect(await remarksIn({ of: 'buzz', from: 1 })).toEqual([])
  })

  it('of what is cut together for a person says nothing of how it ends, up to its end as well', async () => {
    const heard = alone(shaped(tone(13, 330), (sec) => 0.5 * Math.min(1, (13 - sec) / 0.02)))
    for (const kind of ['reel', 'trial'] as const) {
      const { name } = await host.works.keep(workOf(`Doubts ${kind}`, 1, kind), [heard])
      const { report } = await given({ of: name, from: 1 })
      expect({ problems: report.problems, remarks: report.remarks }).toEqual({
        ...{ problems: [], remarks: [] },
      })
    }
    const { name } = await host.works.keep(workOf('Cut off', 1, 'trial'), [steady(13)])
    expect(await problemsIn({ of: name, from: 1 })).toEqual([])
  })

  it('of a rehearsal says nothing of how that ends either, which is where its script does', async () => {
    const heard = alone(shaped(tone(13, 330), (sec) => 0.5 * Math.min(1, (13 - sec) / 0.02)))
    const { name } = await host.works.keep(workOf('Harbour', 1, 'rehearsal'), [heard])
    const { report } = await given({ of: name, from: 9 })
    expect([...report.problems, ...report.remarks]).toEqual([])
  })

  it('tells of a side with nothing on it, but not where it was put there or stands so in a game', async () => {
    const [hum] = steady(2).channels
    const left = alone(hum, new Float32Array(hum.length))
    const { document, ...work } = workOf('Hum', 1, 'sound')
    const put = { ...document, layers: { hum: { kind: 'tone', pan: -1 } } }
    const report = await measured('Hum', left)
    await host.works.keep({ ...work, report, document }, [left])
    await host.works.keep({ ...work, report, title: 'Put', document: put }, [left])
    await host.works.keep({ ...workOf('Harbour', 1, 'rehearsal'), report }, [left])
    const codes = async (of: string): Promise<string[]> =>
      (await problemsIn({ of, to: 1 })).filter((code) => code !== 'cut_ending')
    expect(await codes('hum')).toEqual(['one_sided'])
    expect(await codes('put')).toEqual([])
    expect(await codes('harbour')).toEqual([])
  })

  it('of a piece is told of its sides where all of it is, with the parts and the change of that', async () => {
    const parts = { keys: { sound: 'felt-piano', pan: -1 }, low: { sound: 'string-bass', pan: -1 } }
    const walk = { bars: 4, play: { keys: 'C4:2 E4 | G4 F4', low: 'C2:4 | G2' } }
    const written = { title: 'Left walk', tempo: 120, key: 'C major', parts, sections: { A: walk } }
    const { failed, text } = await callTool(makeMusic, written, host)
    expect(failed, text).toBeUndefined()
    const sidesIn = async (args: JsonObject) =>
      (await given(args)).report.problems.filter(({ code }) => code === 'one_sided')
    const [all] = await sidesIn({ of: 'left-walk@1' })
    const [told, ...more] = await sidesIn({ of: 'left-walk@1', from: 2, to: 6 })
    expect(more).toEqual([])
    expect(told).toMatchObject({ parts: all.parts, try: { parts: { keys: { pan: 0 } } } })
    expect(told.try).toEqual(all.try)
    expect(told.said).toMatch(/, as in all of it, where that is the doing of "(keys|low)" and "/)

    // One that plays alone on the left for a while is where it was put, since all of it evens out.
    const [near, far] = [parts.keys, { ...parts.keys, pan: 1 }]
    const solo = {
      ...{ title: 'By turns', parts: { near, far } },
      sections: {
        A: { bars: 2, play: { near: walk.play.keys } },
        B: { bars: 2, play: { far: walk.play.keys } },
      },
    }
    const turns = await callTool(makeMusic, { ...written, ...solo }, host)
    expect(turns.failed, turns.text).toBeUndefined()
    expect(await sidesIn({ of: 'by-turns@1' })).toEqual([])
    const { report } = await given({ of: 'by-turns@1', to: 2 })
    expect(report.whole.lean).toBeLessThan(-6)
    expect(report.problems.filter(({ code }) => code === 'one_sided')).toEqual([])
  })

  it('of one variation of a sound is where its recipe puts it as well', async () => {
    const [hum] = steady(2).channels
    const left = alone(hum, new Float32Array(hum.length))
    const { document, ...work } = workOf('Hum', 1, 'sound')
    const put = { ...document, layers: { hum: { kind: 'tone', pan: -1 } } }
    const even = await measured('Hum', steady(2))
    await host.works.keep({ ...work, report: even, document: put }, [left, left])
    expect(await problemsIn({ of: 'hum@1-2', to: 1 })).toEqual([])
    expect(await problemsIn({ of: 'hum@1-2' })).toEqual(['cut_ending'])
  })

  it('of what is a stretch of a script itself is told by the file, and by the script what it is', async () => {
    const work = workOf('Harbour', 1, 'rehearsal')
    const game = { stretch: [30, 33] } as unknown as GameReport
    await host.works.keep({ ...work, report: { ...work.report, game } }, [steady(3)])
    const its =
      'It is the script from 30 to 33 s, and here the seconds of its file count, from 0 on'
    expect(await refusal({ of: 'harbour', from: 31, to: 35 })).toContain(
      `${its}: {"from":1,"to":3} has what the script has there.`,
    )
    // Seconds that it has by neither clock are none that could be meant.
    expect(await refusal({ of: 'harbour', from: 12, to: 14 })).toContain(
      `more than "from". ${its}.`,
    )
    expect(await done({ of: 'harbour', from: 1, to: 3 })).toContain(`from 1 s to 3 s.\n${its}.\n`)
  })

  it('of what was made here is told as something that a person is still to hear', async () => {
    await host.works.keep(pieceOf('Night'), [steady(3)])
    const last = async (args: JsonObject): Promise<string> =>
      (await done(args)).split('\n').slice(-1)[0]
    const stretches: JsonObject[] = [{ from: 1 }, { to: 2 }, { from: 1, to: 2 }]
    for (const stretch of stretches) {
      // The report that the piece was made with looked at its notes.
      expect(await last({ of: 'night', ...stretch })).toMatch(
        /^This was measured, and nobody has heard it\. /,
      )
    }
    host = { ...host, ...withFiles({ './door.wav': hit(2) }) }
    expect(await last({ of: './door.wav', to: 1 })).toMatch(/ Nobody looked at its notes, /)
  })

  it('can be ten milliseconds long, of which one is let in and out', async () => {
    const { report } = await given({ of: 'swell', from: 1.5, to: 1.51 })
    const heard = partOf(1.5 * RATE, 1.5 * RATE + RATE / 100, 0.0005)
    expect(report).toEqual({ ...(await measured('Swell', heard)), problems: [] })
  })

  it('that is no part of it is refused, with how long it is', async () => {
    for (const [said, from, to] of [
      ['from 3 s on', 3],
      ['from 5 s to 6 s', 5, 6],
      ['from 2 s to 2 s', 2, 2],
      ['from 2 s to 1 s', 2, 1],
      ['from 1 s to 1.000001 s', 1, 1.000001],
    ] as const) {
      expect(await refusal({ of: 'swell', from, ...(to !== undefined && { to }) })).toContain(
        `swell@1 ("Swell") is 3 s long. There is nothing of it ${said}: `,
      )
    }
    expect(jobs).toEqual([])
    expect(await refusal({ of: 'swell', from: -1 })).toContain('"from"')
  })

  it('is all that is read of a file that is too long to be heard as one sound', async () => {
    const [place, whole] = ['~/Takes/Evening.wav', 1260]
    const other = './Morning.wav'
    const asked: FileRun[] = []
    host = {
      ...host,
      ...withFiles({ [other]: steady(3, 0.1) }),
      hearFile: (name) =>
        name === place
          ? Promise.reject(new Error(`"${name}" is longer than 10 minutes.`))
          : Promise.resolve(filed(name, steady(3)).found),
    }
    const { openFile } = host
    const openLong: ToolHost['openFile'] = (name, run = {}) => {
      if (name !== place) return openFile?.(name, run) ?? Promise.reject(new Error(name))
      const { from = 0, to = whole } = run
      asked.push({ from, to })
      const seconds = Math.max(0, Math.min(to, whole) - from)
      return seconds > 600
        ? Promise.reject(new Error(`${seconds} s are too much as well.`))
        : Promise.resolve({ ...steady(seconds), wholeSeconds: whole })
    }
    host = { ...host, openFile: openLong }
    const stretch = { of: place, from: 1200, to: 1201 }
    expect(await done(stretch)).toContain(
      `This is ${place} ("Evening"), a file, from 1200 s to 1201 s.\n`,
    )
    // What was read is all of what was asked for, and it is cut at both ends all the same.
    const cut = eased(steady(1), 0.005, { start: true, end: true })
    expect(await given(stretch)).toEqual({
      name: place,
      report: { ...(await measured('Evening', cut)), problems: [] },
    })
    expect(asked).toEqual(Array(2).fill({ from: 1200, to: 1201 }))
    // Another that is read whole is cut in the same place.
    const early = { of: place, from: 1, to: 2, against: other }
    expect(await done(early)).toContain(
      `\nIt is set beside ${other} ("Morning"), a file, from 1 s to 2 s.\n`,
    )
    for (const to of [undefined, 2000]) {
      const end = { of: place, from: 1259, ...(to !== undefined && { to }) }
      expect(await done(end)).toContain(', from 1259 s to 1260 s.\n')
      // It stops with the file.
      expect(await problemsIn(end)).toEqual(['cut_ending'])
    }
    expect(await refusal({ of: place, from: 1260 })).toBe(
      `${place} ("Evening") is 1260 s long. There is nothing of it from 1260 s on: "from" has to be less than that, and "to" more than "from".`,
    )
    expect(await refusal({ of: place, from: 1, to: 702 })).toBe('of: 701 s are too much as well.')
    // All of it is still more than is heard at once.
    for (const all of [{}, { from: 0 }] as JsonObject[]) {
      expect(await refusal({ of: place, ...all })).toBe(`of: "${place}" is longer than 10 minutes.`)
    }
  })

  it('of a file that cannot be read is refused in the words of whoever tried', async () => {
    host = { ...host, ...withFiles({}) }
    for (const of of ['./a.wav', 'a.wav']) {
      expect(await refusal({ of, from: 1, to: 2 })).toBe(`of: There is no file at "${of}".`)
    }
    // An id is the place of none.
    expect(await refusal({ of: 'lib:aaaaaaaaaaaa', from: 1 })).toContain('the id of a sound')
  })

  it('has a picture of its own', async () => {
    const { pictures = [] } = await call({ of: 'swell', from: 1, to: 2, picture: true })
    expect(pictures.map((png) => [...png.slice(0, 4)])).toEqual([PNG])
  })
})

// --- One beside another --------------------------------------------------------------------------

describe('a sound beside another', () => {
  it('is told what is different in it', async () => {
    await made('Loud', [hit(0.3), steady(1, 0.5)])
    host = { ...host, ...withFiles({ './Soft.wav': steady(1.5, 0.25) }) }
    // Twice as strong is six decibels more.
    const its = { of: 'loud@1-2', against: './Soft.wav' }
    const text = await done(its)
    expect(text).toContain('\nIt is set beside ./Soft.wav ("Soft"), a file.\n')
    expect(text).toContain('\nbeside ./Soft.wav ("Soft"): the whole +6.0 dB; 0.5 s shorter')
    expect(await done({ of: './Soft.wav', against: 'loud@1-2' })).toContain(
      '\nbeside loud@1-2 ("Loud"): the whole -6.0 dB; 0.5 s longer',
    )
    const { data, pictures } = await call({ ...its, picture: true })
    expect(data).toMatchObject({ name: 'loud@1-2', report: { title: 'Loud' } })
    expect(pictures).toHaveLength(1)
  })

  it('is measured over the same stretch', async () => {
    const rising = shaped(tone(2, 330, [[1, 1]]), (sec) => (sec < 1 ? 0.2 : 0.8))
    await made('Rising', [alone(rising)])
    host = { ...host, ...withFiles({ './Steady.wav': steady(2, 0.4) }) }
    const its = { of: 'rising', against: './Steady.wav' }
    const text = await done({ ...its, from: 0.2, to: 0.8 })
    expect(text).toContain(
      '\nIt is set beside ./Steady.wav ("Steady"), a file, from 0.2 s to 0.8 s.\n',
    )
    // Half as strong and twice as strong, each of two figures to the tenth.
    expect(text).toMatch(/\): the whole -6\.[01] dB; no other figure is much different\n/)
    expect(await done({ ...its, from: 1.2, to: 1.8 })).toMatch(
      /\): the whole \+6\.[01] dB; no other figure is much different\n/,
    )
    expect(await refusal({ ...its, from: 2 })).toMatch(
      /^rising@1 .* is 2 s long\..*\n\.\/Steady\.wav .* is 2 s long\./,
    )
  })

  it('that is the same sound is told of as that, since it is no word on either', async () => {
    await made('Tone', [steady(1), steady(1, 0.2)])
    const same = '\nBoth are the same, so nothing can be different.'
    // What it was made from is read for all of its variations and not for one of them.
    for (const [of, said] of [
      ['tone', 'nothing in it is different'],
      ['tone@1-2', 'no figure is much different'],
    ]) {
      const text = await done({ of, against: of })
      expect(text).toContain(`${same}\n`)
      expect(text).toContain(`: ${said}\n`)
    }
    // A stretch that was to be set beside all of it is set beside that stretch.
    for (const span of [{ from: 0.5 }, { to: 0.5 }] as JsonObject[]) {
      expect(await done({ of: 'tone', against: 'tone@1', ...span })).toContain(
        `${same} All of it is measured without "from" and "to".\n`,
      )
    }
    expect(await done({ of: 'tone@1-1', against: 'tone@1-2' })).not.toContain('Both are')
  })

  it('is not told that it alone ends badly, where the other is cut before its end', async () => {
    const beside = async (of: string, against: string, more: JsonObject = {}): Promise<string> =>
      (await done({ of, against, ...more })).split('\n').find((it) => it.startsWith('beside ')) ??
      ''
    await made('Short', [steady(1)])
    await made('Long', [steady(3)])
    host = { ...host, ...withFiles({ './Long.wav': steady(3) }) }
    const first = { from: 0, to: 1 }
    expect(await problemsIn({ of: 'short@1', ...first })).toEqual(['cut_ending'])
    for (const long of ['long@1', './Long.wav']) {
      expect(await beside('short@1', long, first)).not.toContain('cut_ending')
      expect(await beside(long, 'short@1', first)).not.toContain('cut_ending')
    }
    // What a person is to answer is over with its last question. What goes round has no end to cut.
    const { report } = await given({ of: 'long@1', ...first })
    for (const kind of ['reel', 'trial'] as const) {
      const work = { ...workOf(`Doubts ${kind}`, 1, kind), report }
      const { name } = await host.works.keep(work, [steady(1)])
      expect(await beside('short@1', name)).not.toContain('cut_ending')
    }
    await made('Round', [steady(1)], true)
    expect(await beside('short@1', 'round@1')).toContain('a problem here alone: cut_ending')
  })

  it('is compared by the reports there are, which know of the parts of a piece', async () => {
    await host.works.keep(pieceOf('Night'), [steady(1)])
    await host.works.keep(pieceOf('Night', { louder: 3 }), [steady(1)])
    expect(await done({ of: 'night@2', against: 'night@1' })).toContain(
      '\nbeside night@1 ("Night"): "bass" +3.0 dB against the rest',
    )
    // What no figure tells is in what both are written as.
    const { document, ...open } = pieceOf('Night')
    const fields: JsonObject[] = [{}, { moves: { level: [-6, 0] } }, { pan: 0.2 }]
    for (const more of fields) {
      const parts = { keys: { sound: 'felt-piano', ...more } }
      await host.works.keep({ ...open, document: { ...document, parts } }, [steady(1)])
    }
    expect(await done({ of: 'night@4', against: 'night@3' })).toContain(
      '\nbeside night@3 ("Night"): moves here alone: "keys.level" (over the whole piece); no other figure',
    )
    expect(await done({ of: 'night@5', against: 'night@3' })).toContain(
      '\nbeside night@3 ("Night"): different: "keys" (pan); no other figure is much different\n',
    )
    expect(jobs).toEqual([])
    // A piece beside a sound is told as any two sounds are.
    host = { ...host, ...withFiles({ './Steady.wav': steady(0.4) }) }
    expect(await done({ of: 'night@2', against: './Steady.wav' })).toContain(
      '\nbeside ./Steady.wav ("Steady"): ',
    )
    expect(jobs).toEqual(['measure'])
  })

  it('is not held against what something of another kind was made from', async () => {
    await made('Thud', [hit(0.4)])
    const { report } = await given({ of: 'thud' })
    for (const kind of ['reel', 'trial'] as const) {
      const document = { format: 1, as: 'chords', sounds: ['organ', 'felt-piano'] }
      const work = { ...workOf(`Doubts ${kind}`, 1, kind), document, report, recordings: ['a'] }
      const { name } = await host.works.keep(work, [hit(0.4)])
      for (const [of, against] of [
        [name, 'thud'],
        ['thud', name],
      ]) {
        expect(await done({ of, against }), of).toContain(': no figure is much different\n')
      }
    }
  })

  it('is told that it plays something else where both name the same file', async () => {
    const parts = { take: { sound: './take.wav' } }
    const { document, ...open } = pieceOf('Night')
    for (const recordings of [['a 1'], ['b 1'], undefined]) {
      const work = { ...open, document: { ...document, parts }, recordings }
      await host.works.keep(work, [steady(1)])
    }
    expect(await done({ of: 'night@2', against: 'night@1' })).toContain(
      '\nbeside night@1 ("Night"): a sound in it is another one under the same name, or is taken for something else; no other figure is much different\n',
    )
    // Of a version from before that was kept nobody knows.
    expect(await done({ of: 'night@3', against: 'night@1' })).toContain(
      '\nbeside night@1 ("Night"): nothing in it is different\n',
    )
  })
})

// --- Beside recordings that were kept as numbers --------------------------------------------------

describe('a sound beside the recordings of a profile', () => {
  const NAME = 'late pianos'
  let records: Records

  beforeEach(() => {
    records = memoryRecords()
    host = { ...host, records }
  })

  /** Keeps recordings that are alike but for their bass, which lies so far over an even mix. */
  const keep = (name: string, ...bass: readonly number[]): Promise<void> =>
    records.keep('profiles', name, {
      ...{ format: 1, title: name },
      tracks: bass.map((over) => ({
        ...{ loudness: -16, range: 6, width: -12, overLoudness: 14, seconds: 200 },
        balance: [0, over, 0, 0, 0, 0, 0],
      })),
    })
  /** A piece that measures the same, with its bass so far over an even mix, and is told of that. */
  function heavy(title: string, over: number): Work {
    const { report, ...work } = pieceOf(title)
    const whole = { ...report.whole, loudness: -16, peak: -2, range: 6, width: -12 }
    const remarks = [{ code: 'lopsided' as const, said: 'the bass is over all the rest' }]
    return {
      ...work,
      report: { ...report, remarks, whole: { ...whole, balance: [0, over, 0, 0, 0, 0, 0] } },
    }
  }
  /** Has a piece go by recordings, or by an even mix. */
  const goBy = ({ document }: Work, name: string, profile: string | null): Promise<void> =>
    records.keep('beside', recordOf({ name, document }), { profile })
  const beside = async (): Promise<unknown> =>
    (await records.all('beside')).map(({ record }) => record)
  const inside = (name: string, count = 2): string =>
    `\nbeside "${name}", ${count} recordings: inside all that they span\n`

  it.each([
    [4, 3, 6],
    [9, 7, 11],
  ])(
    'has nothing said against a bass %i dB over an even mix, where theirs are %i to %i',
    async (over, low, high) => {
      await keep(NAME, low, high)
      await host.works.keep(heavy('Night', over), [steady(1)])
      const text = await done({ of: 'night', profile: NAME })
      expect(text).toContain('\nbeside "late pianos", 2 recordings: ')
      expect(text).not.toContain('outside')
      expect(text).not.toContain('the bass is over')
      expect((await given({ of: 'night', profile: NAME })).report.remarks).toEqual([])
      expect(jobs).toEqual([])
    },
  )

  it('is told what lies outside of them', async () => {
    await keep(NAME, 3, 6)
    await host.works.keep(heavy('Night', 10), [steady(1)])
    // Beside two recordings a band has 4 dB of room over the higher one, and here it is more than that.
    await host.works.keep(heavy('Day', 10.5), [steady(1)])
    expect(await done({ of: 'night', profile: NAME })).toContain(
      '\nbeside "late pianos", 2 recordings: near enough in all, with bass +4.0 dB from the nearest\n',
    )
    const text = await done({ of: 'day', profile: NAME })
    expect(text).toContain(
      '\nlopsided beside "late pianos", 2 recordings: outside in bass +4.5 dB from the nearest\n',
    )
    const { report } = await given({ of: 'day', profile: NAME })
    expect(report.profile?.outside).toEqual([{ figure: 'bass', by: 4.5 }])
  })

  it('is told each figure in which it lies outside, where the text of what is made counts some', async () => {
    await keep(NAME, 3, 6)
    const { report, ...work } = heavy('Night', 9)
    const far = { loudness: -28, peak: -4, range: 20, width: 2, balance: [9, -9, 8, -9, 9, -8, 9] }
    const its = { ...report, whole: { ...report.whole, ...far } }
    await host.works.keep({ ...work, report: its }, [steady(1)])
    const lineOf = (text: string): string =>
      text.split('\n').find((each) => each.includes('beside those 2 recordings: ')) ?? ''
    const [{ report: beside }, text] = [
      await given({ of: 'night', profile: NAME }),
      await done({ of: 'night', profile: NAME }),
    ]
    const { outside = [] } = beside.profile ?? {}
    expect(outside).toHaveLength(11)
    for (const { figure, by } of outside) {
      expect(lineOf(text)).toContain(`${figure} ${(by ?? 0) > 0 ? '+' : ''}${by?.toFixed(1)}`)
    }
    expect(lineOf(text)).not.toContain(' more')
    // The rest of the line is what it is there, and none of this is kept in the report.
    expect(lineOf(reportText(beside))).toMatch(/, and \d more; /)
    expect(lineOf(text).split('; ').slice(1)).toEqual(
      lineOf(reportText(beside)).split('; ').slice(1),
    )
  })

  it('of a piece is read beside what that goes by, whole and in a stretch of it', async () => {
    await keep(NAME, 3, 6)
    const night = heavy('Night', 9)
    const { report } = await host.works.keep(night, [steady(4)])
    const plain = await call({ of: 'night' })
    expect(plain.data).toEqual({ name: 'night@1', report })
    expect(plain.text).toContain('the bass is over all the rest')
    await goBy(night, 'night@1', NAME)
    const text = await done({ of: 'night' })
    expect(text).toContain(
      '\nbeside "late pianos", 2 recordings: near enough in all, with bass +3.0 ',
    )
    expect(text).not.toContain('the bass is over all the rest')
    expect((await given({ of: 'night' })).report.profile).toMatchObject({ title: NAME, of: 2 })
    expect(await done({ of: 'night', from: 1, to: 3 })).toContain('outside "late pianos" in ')
    // Whoever names what it goes by anyway is told nothing else.
    expect(await done({ of: 'night', profile: 'Late-Pianos' })).toBe(text)
    // They can have been forgotten, and measured again under the name in other capitals.
    await records.drop('profiles', NAME)
    await keep('Late Pianos', 3, 6)
    const again = await done({ of: 'night' })
    expect(again).toBe(text.replaceAll(NAME, 'Late Pianos'))
    expect(await done({ of: 'night', profile: 'late pianos' })).toBe(again)
    // An even mix that was asked for is no profile, and what goes by none is told as it is.
    await goBy(night, 'night@1', null)
    expect(await call({ of: 'night' })).toEqual(plain)
    expect(await call({ of: 'night', profile: 'none' })).toEqual(plain)
  })

  it('that is a stretch is told as one beside whole recordings, and nothing is asked for it', async () => {
    await keep(NAME, 3, 6)
    const night = heavy('Night', 9)
    await host.works.keep(night, [steady(8)])
    await goBy(night, 'night@1', NAME)
    host = { ...host, ...withFiles({ './Hum.wav': steady(8), './Hiss.wav': alone(noise(8, 0.3)) }) }
    const stretch =
      /\nbeside (?:"late pianos", 2|those 2) recordings: outside in [^\n]*; this is a stretch beside whole recordings, and one of theirs can lie outside too\n/
    const calls: readonly JsonObject[] = [
      { of: 'night', from: 1, to: 7 },
      { of: './Hum.wav', against: './Hiss.wav', from: 1, profile: NAME },
    ]
    for (const args of calls) {
      const text = await done(args)
      expect(text).toMatch(stretch)
      expect(text).not.toMatch(/nearer|worth a look/)
      const { profile, remarks } = (await given(args)).report
      const figures = [...(profile?.outside ?? []), ...(profile?.near ?? [])].map(
        ({ figure }) => figure,
      )
      // Of a tone that goes on as it is the range is none, and theirs is 6.
      expect([figures.includes('loudness'), figures.includes('range')]).toEqual([true, false])
      expect([profile?.isStretch, profile?.unknown, remarks]).toEqual([true, undefined, []])
    }
    expect(await done({ of: 'night', from: 1, to: 7 })).toMatch(
      /\. Ask the person to listen before you change more\.$/,
    )
    // What it is set beside is the same stretch of that, and is read in the same way.
    const [, set] = calls
    expect(await done(set)).toMatch(/ in its balance [^\n]*$/m)
    expect(await done(set)).not.toMatch(/ alone: [^;\n]*range/)
    // What is asked for up to a place behind its end is all of it, and is told as that.
    const whole = await done({ of: './Hum.wav', profile: NAME })
    const { report } = await given({ of: './Hum.wav', to: 9, profile: NAME })
    expect(report.profile?.outside.map(({ figure }) => figure)).toContain('range')
    expect(await done({ of: './Hum.wav', to: 9, profile: NAME })).toBe(whole)
    expect(whole).not.toContain('stretch')
  })

  it('of a piece is read beside something else once, and says what that goes by', async () => {
    await keep(NAME, 9, 9)
    await keep('loud guitars', 9, 9, 9)
    const night = heavy('Night', 9)
    await host.works.keep(night, [steady(4)])
    const plain = await done({ of: 'night' })
    const lasts = (profile: string): string =>
      ` here, this once. {"from":"night@1","profile":"${profile}"} in make_music has it go by that, with each version after it.\n`
    const once = await done({ of: 'night', profile: NAME })
    expect(once).toContain(`\nIt is read beside "late pianos"${lasts(NAME)}`)
    expect(once).toContain(inside(NAME))
    expect(await beside()).toEqual([])
    expect(await done({ of: 'night' })).toBe(plain)

    await goBy(night, 'night@1', NAME)
    const own = await done({ of: 'night' })
    const evenly = await done({ of: 'night', profile: 'none' })
    expect(evenly).toContain(
      `\nIt goes by "late pianos", and is read beside an even mix${lasts('none')}`,
    )
    expect(evenly).toContain('the bass is over all the rest')
    expect(evenly).not.toContain('beside "late pianos",')
    const others = await done({ of: 'night', from: 1, profile: 'Loud guitars' })
    expect(others).toContain(
      `\nIt goes by "late pianos", and is read beside "loud guitars"${lasts('loud guitars')}`,
    )
    expect(others).toContain('outside "loud guitars" in ')
    expect(await beside()).toEqual([{ profile: NAME }])
    expect(await done({ of: 'night' })).toBe(own)
  })

  it('of a piece that is the only one of them is read beside an even mix, and says that and no other thing', async () => {
    await keep(NAME, 3, 6)
    const night = heavy('Night', 9)
    const { report } = await host.works.keep(night, [steady(4)])
    const title = 'tonight'
    const its = profileRecord({ title, tracks: [trackOf(report.whole)] })
    await records.keep('profiles', title, its)
    const [which, ...plain] = (await done({ of: 'night' })).split('\n')
    const only =
      'This is the only recording of "tonight", so there is no other one to read it beside, and it is read beside an even mix.'
    const itself = '{"from":"night@1","profile":"tonight"} in make_music has it go by "tonight"'
    for (const [profile, more] of [
      [null, [`${itself}, with each version after it.`]],
      [NAME, [`It goes by "late pianos". ${itself}, with each version after it.`]],
      [title, []],
    ] as const) {
      await goBy(night, 'night@1', profile)
      const lines = (await done({ of: 'night', profile: title })).split('\n')
      expect(lines).toEqual([which, only, ...more, ...plain])
    }
    expect((await done({ of: 'night' })).split('\n')).toEqual([which, only, ...plain])
  })

  it('keeps nothing of what was read beside them, whatever it is', async () => {
    await keep(NAME, 3, 6)
    const library = libraryOf({ '/music': [filed('Tone.wav', steady(1))] })
    const keeping = (): Promise<never> => Promise.reject(new Error('The disk is full.'))
    host = { ...host, library, ...withFiles({ './Hum.wav': steady(2) }) }
    await made('Tap', [hit(0.5), hit(0.5, 2)])
    await host.works.keep(heavy('Night', 4), [steady(1)])
    host = { ...host, records: { ...records, keep: keeping } }
    const calls: readonly JsonObject[] = [
      ...[{ of: 'Tone' }, { of: './Hum.wav' }, { of: 'tap' }, { of: 'tap@1-2' }],
      ...[{ of: 'night' }, { of: 'night', from: 0.5 }, { of: './Hum.wav', against: 'night' }],
    ]
    for (const args of calls) {
      const text = await done({ ...args, profile: NAME })
      expect(text).toMatch(/\n(?:[a-z, ]+ )?beside (?:"late pianos", 2|those 2) recordings: /)
      expect(text).not.toContain('full')
      // What is no piece goes by nothing, and has no next version.
      expect(text.includes('make_music')).toBe(args.of === 'night')
    }
    expect(await beside()).toEqual([])
  })

  it('is measured also where nobody can say which profiles there are', async () => {
    await keep(NAME, 3, 6)
    const night = heavy('Night', 9)
    await host.works.keep(night, [steady(1)])
    await goBy(night, 'night@1', NAME)
    const calls: readonly JsonObject[] = [
      { of: 'night' },
      { of: 'night', profile: NAME },
      { of: 'night', profile: 'none' },
    ]
    const texts = await Promise.all(calls.map((args) => done(args)))
    const denied = (): Promise<never> => Promise.reject(new Error('The folder is closed.'))
    host = { ...host, records: { ...records, all: denied } }
    // Nobody can say either what they said of it before, which is told.
    const unread = 'What they said before does not count here: The folder is closed.'
    expect(await Promise.all(calls.map((args) => done(args)))).toEqual(
      texts.map((text) => text.replace('\n\n', `\n${unread}\n\n`)),
    )
  })

  it('that is one of them is read beside the others, and beside an even mix where there is none', async () => {
    host = { ...host, ...withFiles({ './Hum.wav': steady(2) }) }
    const { whole } = (await given({ of: './Hum.wav' })).report
    const its = {
      ...{ loudness: whole.loudness, range: whole.range, width: whole.width },
      ...{ balance: [...whole.balance], seconds: whole.seconds },
      overLoudness: Number(((whole.peak ?? NaN) - (whole.loudness ?? NaN)).toFixed(1)),
    }
    const put = (...tracks: readonly JsonObject[]): Promise<void> =>
      records.keep('profiles', NAME, { format: 1, title: NAME, tracks: [...tracks] })
    const louder = { ...its, loudness: (whole.loudness ?? NaN) + 9 }
    await put(its, louder, { ...louder, seconds: 9 })
    const text = await done({ of: './Hum.wav', profile: NAME })
    expect(text).toContain(
      '\nbeside "late pianos": it is one of the 3, and is read beside the other 2: outside in loudness -9.0 dB',
    )
    await put(its)
    const plain = (await done({ of: './Hum.wav' })).split('\n')
    const only =
      'This is the only recording of "late pianos", so there is no other one to read it beside, and it is read beside an even mix.'
    expect((await done({ of: './Hum.wav', profile: NAME })).split('\n')).toEqual([
      ...plain.slice(0, 2),
      only,
      ...plain.slice(2),
    ])
  })

  it('is set against another sound that is read beside them too', async () => {
    await keep(NAME, 3, 6)
    await host.works.keep(heavy('Night', 2), [steady(1)])
    await host.works.keep(heavy('Night', 12.5), [steady(1)])
    const differs = async (of: string, against: string, profile = NAME): Promise<unknown> =>
      / in its balance .*$/m.exec(await done({ of, against, profile }))?.[0]
    const end = 'no other figure is much different'
    expect(await differs('night@2', 'night@1')).toBe(
      ` in its balance bass +10.5 dB; outside here alone: bass; ${end}`,
    )
    expect(await differs('night@1', 'night@2')).toBe(
      ` in its balance bass -10.5 dB; outside there alone: bass; ${end}`,
    )
    expect(await differs('night@2', 'night@1', 'none')).toBe(
      ` in its balance bass +10.5 dB; ${end}`,
    )
  })

  it('that is silent has nothing to compare', async () => {
    await keep(NAME, 3, 6)
    host = { ...host, ...withFiles({ './Hush.wav': alone(new Float32Array(RATE)) }) }
    const text = await done({ of: './Hush.wav', profile: NAME })
    expect(text).toContain('\nbeside "late pianos", 2 recordings: nothing is heard in it')
    expect(text).not.toMatch(/NaN|Infinity/)
  })

  it('is told how it is read beside them, where a name of a sound is that of a profile', async () => {
    await keep(NAME, 3, 6)
    host = { ...host, ...withFiles({ './Hum.wav': steady(2) }) }
    const said = '"late pianos" is a profile of 2 recordings, and no sound is kept of one.'
    expect(await refusal({ of: './Hum.wav', against: 'Late pianos', from: 1 })).toBe(
      `against: ${said} {"of":"./Hum.wav","from":1,"profile":"late pianos"} reads a sound beside it.`,
    )
    expect(await refusal({ of: NAME, against: 'neither' })).toMatch(
      /^of: "late pianos" is a profile .* one\. \{"of":"…","profile":"late pianos"\} reads a sound beside it\.\nagainst: There is nothing named "neither"/,
    )
    // What was made is meant by its name before a profile is.
    await made('Late pianos', [hit(0.5)])
    expect(await done({ of: './Hum.wav', against: NAME })).toContain('\nbeside late-pianos@1 ')
    // Where nobody can say what is a profile, a name that leads nowhere is told of as any other.
    const nowhere = await refusal({ of: 'neither' })
    expect(nowhere).toMatch(/^of: There is nothing named "neither"/)
    const denied = (): Promise<never> => Promise.reject(new Error('The folder is closed.'))
    for (const none of [{ ...records, all: denied, get: denied }, undefined]) {
      host = { ...host, records: none }
      expect(await refusal({ of: 'neither' })).toBe(nowhere)
    }
  })

  it('is told of make_profile first where it is a folder, whatever it was named for', async () => {
    const folder = '~/Music/Records'
    const openFolder: ToolHost['openFolder'] = (place) =>
      Promise.resolve(place === folder ? { sounds: ['One.wav'], folders: [] } : undefined)
    host = { ...host, ...withFiles({ './Hum.wav': steady(2) }), openFolder }
    const said = `"${folder}" is a folder. make_profile {"name":"…","of":["${folder}"]} keeps what the recordings in it measure, and "profile" then reads a piece beside them. One of them is measured where its own file is named. add_sounds is for sounds to play, which finished records are not.`
    expect(await refusal({ of: folder })).toBe(`of: ${said}`)
    expect(await refusal({ of: './Hum.wav', against: folder })).toBe(`against: ${said}`)
    // What is no folder is told of as before, and so is one that nobody can look into.
    const gone = 'of: There is no file at "./gone.wav".'
    expect(await refusal({ of: './gone.wav' })).toBe(gone)
    // By a name alone nothing on a disk is meant, though a folder there is called so.
    host = { ...host, openFolder: () => Promise.resolve({ sounds: ['One.wav'], folders: [] }) }
    expect(await refusal({ of: 'Records' })).not.toContain('folder')
    for (const none of [undefined, () => Promise.reject(new Error('It is closed.'))]) {
      host = { ...host, openFolder: none }
      expect(await refusal({ of: folder })).toBe(`of: There is no file at "${folder}".`)
    }
  })

  it('is not measured where no profile is called so, and is told all that leads nowhere', async () => {
    await keep(NAME, 3, 6)
    host = { ...host, ...withFiles({ './Hum.wav': steady(2) }) }
    expect(await refusal({ of: './Hum.wav', profile: 'late piano' })).toMatch(
      /^profile: There is no profile "late piano"\. There is "late pianos"\./,
    )
    expect(await refusal({ of: 'neither', profile: 'loud' })).toMatch(
      /^of: .*"neither".*\nprofile: .*"loud"/,
    )
    expect(opened).toEqual([])
    expect(jobs).toEqual([])
    host = { ...host, records: undefined }
    expect(await refusal({ of: './Hum.wav', profile: NAME })).toContain('nothing is kept here')
  })
})

// --- How it goes -----------------------------------------------------------------------------------

describe('a call of measure_audio', () => {
  beforeEach(() => made('Tap', [hit(0.3), hit(0.3, 2)]))

  it('says how far it is', async () => {
    const heard: [number, string][] = []
    const onProgress = (far: number, said: string): void => void heard.push([far, said])
    await call({ of: 'tap@1-1', against: 'tap@1-2', picture: true }, { onProgress })
    const far = heard.map(([done]) => done)
    expect(far[0]).toBe(0)
    // Each is further than the one before it.
    expect(far).toEqual([...new Set(far)].sort((a, b) => a - b))
    expect(heard.map(([, said]) => said)).toEqual(['reading', 'measuring', 'drawing'])
  })

  it('ends what it has running', async () => {
    const ended = new Error('the person stopped it')
    for (const when of ['reading', 'measuring', 'drawing']) {
      const end = new AbortController()
      jobs = []
      const onProgress = (_: number, said: string): void => {
        if (said === when) end.abort(ended)
      }
      const run = { signal: end.signal, onProgress }
      await expect(call({ of: 'tap@1-1', picture: true }, run), when).rejects.toBe(ended)
      expect(jobs, when).toEqual(when === 'drawing' ? ['measure'] : [])
    }
  })

  it('ends the reading of a file', async () => {
    const ended = new Error('the person stopped it')
    const place = './a.wav'
    for (const slow of ['hearFile', 'openFile'] as const) {
      const end = new AbortController()
      let isEnded = false
      const reading = (_: string, { signal }: FileRun = {}): Promise<never> =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            isEnded = true
            reject(ended)
          })
          end.abort(ended)
          if (!signal) reject(new Error('nothing would end it'))
        })
      host = { ...host, ...withFiles({ [place]: hit(0.3) }), [slow]: reading }
      await expect(call({ of: place }, { signal: end.signal }), slow).rejects.toBe(ended)
      expect(isEnded, slow).toBe(true)
    }
    expect(jobs).toEqual([])
  })

  it('hands what ends it to the one that measures', async () => {
    const end = new AbortController()
    const signals: unknown[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        signals.push(run?.signal)
        return inline.run(name, input, run)
      },
    }
    host = { ...host, workers }
    await call({ of: 'tap@1-1', against: 'tap@1-2' }, { signal: end.signal })
    expect(signals).toEqual([end.signal, end.signal])
  })
})
