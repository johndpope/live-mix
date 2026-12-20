// The tool a piece of music is made with, over the whole way from a document
// to its sound, its picture and its report.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import {
  dying,
  hertz,
  laid,
  noise,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { type InstrumentZone } from '../../library/types'
import { inline, type Workers } from '../jobs'
import { type Report } from '../report'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { makeSound } from '../tools/make-sound'
import { Making } from '../tools/making'
import { measureAudio } from '../tools/measure-audio'
import { asTold } from '../tools/profiles'
import { memoryRecords, type Records } from '../tools/records'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { filed, hostOf, kitOf, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The jobs that were done, by name, since the test began. */
let jobs: string[]
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeMusic, args, host, run)

beforeEach(() => {
  jobs = []
  host = hostOf({ workers: counting })
})

/** The JSON that stands alone on a line of its description. */
const examples = makeMusic.description
  .split('\n')
  .filter((line) => line.startsWith('{'))
  .map((line) => JSON.parse(line) as JsonObject)

/** A hit, and another one for each number. */
const hit = (number: number): PlanarAudio => ({
  channels: [shaped(noise(0.4, 0.5, number), dying(0.4))],
  sampleRate: RATE,
})

const SHORT: JsonObject = {
  ...{ title: 'Short', tempo: 240 },
  parts: { keys: { sound: 'felt-piano' }, bass: { sound: 'sub-bass' } },
  sections: { A: { bars: 1, chords: 'Dm', play: { keys: 'D4:2 F4:2', bass: { follow: 'bass' } } } },
}

describe('make_music', () => {
  it('makes what its description shows, saying only whose tune that is, and then the change it shows', async () => {
    const [piece, change] = examples
    expect(examples).toHaveLength(2)
    expect(makeMusic.description.indexOf(JSON.stringify(piece))).toBeLessThan(400)

    const first = await call({ piece })
    // Nothing of it was filled in or mended, or that would stand before the report.
    expect(first.text).toMatch(
      /^harbour-at-six@1 is made\.\n\nHarbour at six: 1 thing to put right\. 2\d\.\d s, 8 bars, 84 BPM, D minor/,
    )
    expect(first.text).toMatch(
      /\n1\. sections: They play the notes of the example in the description of make_music, [^\n]*\n {3}Write a tune, /,
    )
    const [{ channels, sampleRate }] = await host.works.audio('harbour-at-six@1')
    expect([channels.length, sampleRate]).toEqual([2, 48_000])
    // Eight bars at this tempo, and what rings on after them.
    expect(channels[0].length / sampleRate).toBeGreaterThan((32 * 60) / 84)
    const picture = await host.works.picture('harbour-at-six@1')
    expect([...(picture ?? []).slice(0, 4)]).toEqual([137, 80, 78, 71])

    jobs = []
    const second = await call({ ...change, picture: true })
    expect(second.text).toMatch(/^harbour-at-six@2 is made\.\n/)
    expect(second.text).toContain('since harbour-at-six@1: ')
    expect(second.pictures).toEqual([await host.works.picture('harbour-at-six@2')])
    // Another level is no other sound: only the finished piece is measured anew.
    expect(jobs).toEqual(['measure'])
  })

  it('tells every mistake at once, and takes a change that answers them', async () => {
    const sections = { A: { bars: 1, chords: 'Dmm', play: { keys: 'D4:2 H4:2', flute: 'D5:4' } } }
    const wrong = await call({ piece: { ...SHORT, sections } })
    expect(wrong.failed).toBe(true)
    expect(wrong.text).toContain('Nothing was made: 3 things are wrong.')
    for (const what of ['Dmm', 'H4', 'flute']) expect(wrong.text).toContain(what)
    expect(jobs).toEqual([])

    const play = { keys: 'D4:2 A4:2', flute: null }
    const right = { from: 'short@draft', change: { sections: { A: { chords: 'Dm', play } } } }
    expect((await call(right)).text).toMatch(/^short@1 is made/)
  })

  it("tells of a name that is nobody's alone, and not of what its words would come to", async () => {
    const named = async (sound: string, play: unknown): Promise<string> => {
      const parts = { low: { sound } }
      const sections = { A: { bars: 1, play: { low: play } } } as JsonObject
      return (await call({ piece: { title: 'Away', tempo: 240, parts, sections }, check: true }))
        .text
    }
    const steps = { steps: 'x... x... x... x...' }
    // Made in another folder, say. As words it is nearest to a kit, whose steps name their drums.
    const nobody = await named('own-kick-c2', steps)
    expect(nobody).toMatch(
      /^Nothing was made: one thing is wrong\.\n- parts\.low\.sound: there is no sound "own-kick-c2" here\. One that was made in another folder is named by the place of its file\./,
    )
    expect(nobody).not.toContain('sections.A')
    // Words stay a search, and a slip in a name of what ships is mended.
    const taken = 'is the name of no sound, and the nearest to it was taken:'
    expect(await named('own kick c2', steps)).toContain(`"own kick c2" ${taken}`)
    expect(await named('string-bas', 'C2:4')).toContain(`"string-bas" ${taken} string-bass`)
  })

  it('says what a piece is made of where a text stands in the place of one', async () => {
    const { text } = await call({ piece: 'a song about rain' })
    expect(text).toMatch(/^make_music was not run:\n- "piece": expected object, got string\. /)
    expect(text).toContain('{"title": "…", "parts": {…}, "sections": {…}}')
  })

  it('tells what a piece comes to with nothing rendered', async () => {
    const { text } = await call({ piece: SHORT, check: true })
    expect(text).toContain('It was only checked, and nothing was made.')
    expect(text).toContain('Short: 1.0 s, 1 bar, 240 BPM')
    expect(jobs).not.toContain('measure')
  })

  it.each([
    ['with no hand', {}, true],
    ['with a range and no hand', { range: 24 }, true],
    ['with a range, by which its hand goes', { range: 24, performing: true }, true],
    ['with a hand that hears its instrument', { performing: true }, false],
    ['beside what leads', { role: 'chords' }, false],
    ['on an instrument whose keys lie nearer', { sound: 'tine-piano' }, false],
  ])('says that the keys it leads on are not equally loud: %s', async (_, how, isSaid) => {
    const parts = { tune: { sound: 'felt-piano', ...how } }
    const sections = { A: { bars: 1, play: { tune: 'D4:1 E4:1 F4:1 A4:1' } } }
    const piece = { title: 'A tune', tempo: 240, parts, sections }
    const { text } = await call({ piece, check: true })
    const line =
      'tune leads on felt-piano, whose keys are not equally loud: struck alike and with nothing set ' +
      'of it, D4 is 13 dB softer than E4 and C6 is 24 dB softer than A#3. With "performing": true ' +
      'and no "range" a hand strikes each for how loud it is meant to be.'
    expect(text.split('\n').includes(line)).toBe(isSaid)
    expect(text).toContain('It was only checked, and nothing was made.')
  })

  it('takes a piece that was sent by itself, and says that it did', async () => {
    const { text } = await call({ ...SHORT, check: true })
    expect(text).toContain('- piece: was sent by itself, and was read as {"piece": {…}}')
    expect(text).toContain('Short: 1.0 s, 1 bar, 240 BPM')
  })

  it('says what no figure does of the version before: a pedal, a range and what moves', async () => {
    await call({ piece: SHORT })
    const wave = { lfo: 'sine', every: 1, from: -6, to: 0 }
    const parts = { keys: { pedal: 'chords', range: 24 }, bass: { moves: { level: wave } } }
    const { text } = await call({ from: 'short', change: { parts } })
    expect(text).toContain(
      '\nsince short@1: a pedal now for "keys"; from pp to ff: "keys" 24 dB (before as it comes); ' +
        'moves now: "bass.level" (in waves, over the whole piece); ',
    )
  })

  it('knows a change by what it lacks, wherever it is sent', async () => {
    await call({ piece: SHORT })
    const { text } = await call({ from: 'short', piece: { parts: { bass: { level: -3 } } } })
    expect(text).toContain('- piece: has no "sections", so it was read as a change to short@1')
    expect(text).toMatch(/^short@2 is made/)
  })

  it('plays a sound of the library, a file and a piece that was made before', async () => {
    const [kick, door] = [filed('Drums/Kick 01.wav', hit(1)), hit(2)]
    const credit = () => 'A drummer, of a pack'
    host = {
      ...{ ...host, library: { ...libraryOf({ '/music': [kick] }), credit } },
      hearFile: () => Promise.resolve(filed('', door).found),
      openFile: () => Promise.resolve(door),
    }
    await call({ piece: SHORT })
    const sounds = { mine: 'kick 01', file: './door.wav', made: 'short@1' }
    const parts = Object.fromEntries(
      Object.entries(sounds).map(([name, sound]) => [name, { sound }]),
    )
    const play = { mine: 'x... x...', file: '.x.. .x..', made: { hold: true } }
    const { data, text } = await call({
      piece: { title: 'Together', tempo: 240, parts, sections: { A: { bars: 2, play } } },
    })
    expect(text).toMatch(/^together@1 is made/)
    const { report } = data as unknown as { report: Report }
    expect(report.piece?.parts.map(({ sound }) => sound)).toEqual([
      ...[kick.found.id, './door.wav', 'short@1'],
    ])
    for (const { name, loudness } of report.piece?.parts ?? []) {
      expect(loudness, name).not.toBeNull()
    }
    // What a drummer asks for goes wherever the drum is heard, also in what is made of this.
    expect(report.credits).toEqual(['A drummer, of a pack'])
    const again = { title: 'Again', parts: { all: { sound: 'together@1' } } }
    const hold = { A: { bars: 1, play: { all: { hold: true } } } }
    expect((await call({ piece: { ...again, sections: hold } })).text).toContain(
      '\nto be said wherever it is heard: A drummer, of a pack\n',
    )
    expect((await call({ from: 'short' })).text).not.toContain('to be said')
  })

  it('makes it again where another recording lies at the place it names', async () => {
    let door = hit(2)
    host = {
      ...host,
      hearFile: () => Promise.resolve(filed('', door).found),
      openFile: () => Promise.resolve(door),
    }
    const parts = { door: { sound: './door.wav' }, low: { sound: 'sub-bass' } }
    const sections = { A: { bars: 1, play: { door: 'x... x...', low: 'D2:4' } } }
    const ask = async (): Promise<string> =>
      (await call({ piece: { title: 'Door', tempo: 240, parts, sections } })).text
    expect(await ask()).toMatch(/^door@1 is made\./)
    expect(await ask()).toMatch(/^It is the same as door@1, so nothing was made\./)
    door = hit(3)
    const replaced = await ask()
    expect(replaced).toMatch(/^door@2 is made\./)
    // The document names the same file, and says nothing of it.
    expect(replaced).toContain('\nsince door@1: another recording for "door"; ')
    for (const [name, number] of [
      ['door@1', 2],
      ['door@2', 3],
    ] as const) {
      const { id } = filed('', hit(number)).found
      const recordings = [expect.stringContaining(id)]
      expect(await host.works.open(name)).toMatchObject({ work: { recordings } })
    }
  })

  it('makes it again where what a loop in it is taken for was put right', async () => {
    const note = shaped(tone(0.5, hertz(57)), dying(0.5))
    const struck = [0, 0.5, 1, 1.5].map((at) => [at, note] as const)
    const loop = filed('Loops/Bells 120bpm Am loop.wav', {
      ...{ channels: [laid(2, struck)], sampleRate: RATE },
    })
    const { id } = loop.found
    const library = libraryOf({ '/home/me/Packs': [loop] })
    host = { ...host, library }
    const bells = { sound: id }
    const sections = { A: { bars: 1, play: { bells: { hold: true } } } }
    const piece = { ...{ title: 'Bells', tempo: 120, key: 'A minor' }, parts: { bells }, sections }
    const ask = async (): Promise<string> => (await call({ piece })).text
    expect(await ask()).toMatch(/^bells@1 is made\./)
    expect(await ask()).toMatch(/^It is the same as bells@1, so nothing was made\./)
    await library.correct(id, { by: 'person', key: { root: 11, mode: 'minor' } })
    const moved = await ask()
    expect(moved).toMatch(/^bells@2 is made\./)
    expect(moved).toContain('moved down 2 semitones, from B minor to A minor')
    expect(moved).toContain('\nsince bells@1: the sound of "bells" is taken for something else; ')
    // What it is called changes nothing of what is heard.
    await library.correct(id, { by: 'person', name: 'Little bells', tag: ['glass'] })
    expect(await ask()).toMatch(/^It is the same as bells@2, so nothing was made\./)
  })

  it('makes it again where it was put right what a recording in it is', async () => {
    const struck = [filed('Drums/Snare 01.wav', hit(1)), filed('Drums/Clap 01.wav', hit(2))]
    const [snare, clap] = struck.map(({ found }) => found.id)
    const { path, instrument } = kitOf('Drums/Small kit.sfz', [
      [38, 1],
      [39, 2],
    ])
    const zones = instrument.zones.map((zone, at) => ({ ...zone, sound: [snare, clap][at] }))
    const library = libraryOf({
      '/home/me/Packs': [...struck, { path, instrument: { ...instrument, zones } }],
    })
    host = { ...host, library }
    const ask = async (
      title: string,
      sound: string,
      play: JsonObject | string,
    ): Promise<string> => {
      const sections = { A: { bars: 1, play: { it: play } } }
      return (await call({ piece: { title, tempo: 240, parts: { it: { sound } }, sections } })).text
    }
    const kit = () => ask('Kit', instrument.id, { steps: { snare: 'x... x...' } })
    const alone = () => ask('Alone', snare, 'x... x...')
    expect(await kit()).toMatch(/^kit@1 is made\./)
    expect(await alone()).toMatch(/^alone@1 is made\./)
    // The snare of the kit is the other one of the two now.
    await library.correct(snare, { by: 'person', family: 'clap' })
    await library.correct(clap, { by: 'person', family: 'snare' })
    const other = await kit()
    expect(other).toMatch(/^kit@2 is made\./)
    expect(other).toContain('\nsince kit@1: the sound of "it" is taken for something else')
    expect(await kit()).toMatch(/^It is the same as kit@2, so nothing was made\./)
    // A part goes into the mix as what its sound is.
    await library.correct(snare, { by: 'person', family: 'bass' })
    const low = await alone()
    expect(low).toMatch(/^alone@2 is made\./)
    expect(low).toContain('\nsince alone@1: the sound of "it" is taken for something else')
  })

  it('makes it again where the file of a kit says now that one of its drums ends another', async () => {
    const hats = [filed('Drums/Hat 01.wav', hit(1)), filed('Drums/Open Hat 01.wav', hit(2))]
    const { path, instrument } = kitOf('Drums/Hats.sfz', [
      [42, 1],
      [46, 2],
    ])
    const ask = async (...chokes: InstrumentZone['choke'][]): Promise<string> => {
      const zones = instrument.zones.map((zone, at) => ({
        ...{ ...zone, sound: hats[at].found.id },
        ...(chokes[at] && { choke: chokes[at] }),
      }))
      const kit = { path, instrument: { ...instrument, zones } }
      host = { ...host, library: libraryOf({ '/home/me/Packs': [...hats, kit] }) }
      const play = { it: { steps: { 'open hat': 'x... x...', hat: '..x. ..x.' } } }
      const parts = { it: { sound: instrument.id } }
      const piece = { title: 'Hats', tempo: 240, parts, sections: { A: { bars: 1, play } } }
      return (await call({ piece })).text
    }
    expect(await ask()).toMatch(/^hats@1 is made\./)
    expect(await ask()).toMatch(/^It is the same as hats@1, so nothing was made\./)
    // It keeps its name for that.
    const stopped = await ask({ group: 1 }, { by: [1] })
    expect(stopped).toMatch(/^hats@2 is made\./)
    expect(stopped).toContain('\nsince hats@1: the sound of "it" is taken for something else')
    expect(await ask({ group: 1 }, { by: [1] })).toMatch(/^It is the same as hats@2/)
    expect(await ask({ group: 1 }, { by: [1], fadeSec: 0.2 })).toMatch(/^hats@3 is made\./)
  })

  it('makes it again where one player plays now what several did, and no more than once', async () => {
    const bow = filed('Strings/Cello C3.wav', {
      ...{ channels: [shaped(tone(2, hertz(48)), dying(2))], sampleRate: RATE },
    })
    const { id } = bow.found
    const library = libraryOf({ '/home/me/Packs': [bow] })
    host = { ...host, library }
    await library.correct(id, { by: 'person', family: 'strings' })
    const ask = async (performing: JsonObject = {}): Promise<string> => {
      const parts = { low: { sound: id, performing: { hand: 'strings', ...performing } } }
      const sections = { A: { bars: 1, play: { low: 'C3:2 D3:2' } } }
      return (await call({ piece: { title: 'Low', tempo: 240, parts, sections } })).text
    }
    expect(await ask()).toMatch(/^low@1 is made\./)
    expect(await ask()).toMatch(/^It is the same as low@1, so nothing was made\./)
    // The document says nothing of it. What the recording is called does.
    await library.correct(id, { by: 'person', name: 'Solo cello' })
    const alone = await ask()
    expect(alone).toMatch(/^low@2 is made\./)
    expect(alone).toContain('\nsince low@1: the sound of "low" is taken for something else')
    expect(await ask()).toMatch(/^It is the same as low@2, so nothing was made\./)
  })

  it('says how far it is, from the first part to the picture', async () => {
    const heard: [number, string][] = []
    await call({ piece: SHORT }, { onProgress: (done, said) => heard.push([done, said]) })
    const dones = heard.map(([done]) => done)
    expect(dones).toEqual([...dones].sort((a, b) => a - b))
    expect(dones.every((done) => done > 0 && done < 1)).toBe(true)
    const said = [...new Set(heard.map(([, each]) => each))]
    expect(said).toEqual(['1 of 2 parts are made', 'mixing', 'measuring', 'drawing'])
  })

  it('ends with the call', async () => {
    const end = new AbortController()
    const ended = new Error('the person stopped it')
    const asked = call({ piece: SHORT }, { signal: end.signal, onProgress: () => end.abort(ended) })
    await expect(asked).rejects.toBe(ended)
    // What was sent is all that there is of it.
    expect(await host.works.newest({ kind: 'piece', title: 'Short' })).toBeUndefined()
    expect(await host.works.open('short')).toMatchObject({ draft: { document: SHORT } })
  })
})

// --- Beside recordings ---------------------------------------------------------------------------

describe('a piece that is read beside recordings', () => {
  const [PIANOS, GUITARS] = ['late pianos', 'loud guitars']
  const EVEN = 'an even mix'

  /** The report of SHORT by itself. */
  let plain: Report
  let records: Records

  beforeAll(async () => {
    const { data } = await callTool(makeMusic, { piece: SHORT }, hostOf())
    plain = (data as unknown as { report: Report }).report
  })

  /** Keeps recordings that measure what SHORT does, each so many LU louder. */
  function keep(name: string, ...louder: readonly number[]): Promise<void> {
    const { loudness, peak, range, width, balance, seconds } = plain.whole
    const tracks = louder.map((more) => ({
      ...{ loudness: (loudness ?? NaN) + more, range, width, balance: [...balance], seconds },
      overLoudness: (peak ?? NaN) - (loudness ?? NaN),
    }))
    return records.keep('profiles', name, { format: 1, title: name, tracks })
  }

  beforeEach(async () => {
    records = memoryRecords()
    host = { ...host, records }
    await keep(PIANOS, 10, 10)
    await keep(GUITARS, 5)
  })

  /** What the report in a text is read beside: recordings by their name, or an even mix. */
  const besideIn = (text: string): string | undefined =>
    (/(?:^beside|, (?:but|and) outside) "([^"]*)"/m.exec(text) ??
      /^balance, in dB beside (an even mix) /m.exec(text))?.[1]

  /** The answer of a call that did what was asked. */
  async function done(args: JsonObject): Promise<string> {
    const { text, failed } = await call(args)
    expect(failed, text).toBeUndefined()
    return text
  }
  const measured = async (args: JsonObject): Promise<unknown> =>
    besideIn((await callTool(measureAudio, { of: 'short', ...args }, host)).text)
  /** The bass this much softer, which is another piece for each number. */
  const softer = (level: number): JsonObject => ({ change: { parts: { bass: { level: -level } } } })
  const wrong = { ...SHORT, sections: { A: { bars: 1, chords: 'Dmm', play: { keys: 'D4:4' } } } }
  const mended: JsonObject = { change: { sections: { A: { chords: 'Dm' } } } }

  it('is told beside them at any time, and is not made again for that', async () => {
    expect(besideIn(await done({ piece: SHORT }))).toBe(EVEN)
    jobs = []
    const text = await done({ piece: SHORT, profile: PIANOS })
    expect(text).toMatch(/^It is the same as short@1, so nothing was made\.\n/)
    const louder = '; a higher "mix.loudness" makes it louder\n'
    expect(text).toContain(
      `\nbeside "late pianos", 2 recordings: outside in loudness -10.0 dB from the nearest${louder}`,
    )
    const one = await done({ from: 'short@1', profile: GUITARS })
    expect(one).toContain(
      `\nbeside "loud guitars", one recording alone: outside in loudness -5.0 dB from it${louder}`,
    )
    // Asked for once more, it is told beside what it was told beside last.
    expect(besideIn(await done({ from: 'short' }))).toBe(GUITARS)
    expect(jobs).toEqual([])
  })

  it('has what it is read beside in its data as well, whether it is made or is there', async () => {
    const told = async (args: JsonObject): Promise<unknown> =>
      ((await call(args)).data as unknown as { report: Report }).report.profile
    expect(await told({ piece: SHORT, profile: PIANOS })).toMatchObject({ title: PIANOS, of: 2 })
    expect(await told({ from: 'short' })).toMatchObject({ title: PIANOS, of: 2 })
    expect(await told({ from: 'short', profile: 'none' })).toBeUndefined()
  })

  it('is read beside them in each version after it, until another is named', async () => {
    const beside = async (args: JsonObject): Promise<unknown> => besideIn(await done(args))
    expect(await beside({ piece: SHORT, profile: PIANOS })).toBe(PIANOS)
    expect(await beside({ from: 'short', ...softer(1) })).toBe(PIANOS)
    expect(await beside({ from: 'short', ...softer(2), profile: GUITARS })).toBe(GUITARS)
    expect(await beside({ from: 'short', ...softer(3) })).toBe(GUITARS)
    // It is the version that it is changed from that says so, and not the newest.
    expect(await beside({ from: 'short@2', ...softer(4) })).toBe(PIANOS)
    // One that is written anew under its title is the next version of it as well.
    expect(await beside({ piece: { ...SHORT, tempo: 230 } })).toBe(PIANOS)
    expect(await beside({ from: 'short', ...softer(5), profile: 'none' })).toBe(EVEN)
    expect(await beside({ from: 'short', ...softer(6) })).toBe(EVEN)
    expect(await beside({ from: 'short@3', piece: { ...SHORT, tempo: 220 } })).toBe(GUITARS)
  })

  describe('with an even mix asked for in their place', () => {
    /** The line that says so. */
    const evened = (text: string): string | undefined =>
      text.split('\n').find((line) => line.startsWith('From now on '))
    const said = (name: string): string =>
      `From now on ${name} and each version made from it is read beside an even mix. {"from":"${name}","profile":"late pianos"} brings the recordings back.`

    it('says that this stays, and brings them back by the call it tells', async () => {
      await done({ piece: SHORT, profile: PIANOS })
      const text = await done({ from: 'short', profile: 'none' })
      expect(evened(text)).toBe(said('short@1'))
      expect(besideIn(text)).toBe(EVEN)
      const back = JSON.parse(/\{.*\}/.exec(evened(text) ?? '')?.[0] ?? '') as JsonObject
      expect(besideIn(await done(back))).toBe(PIANOS)
    })

    it('says it of a new version by its own name, and what it was made from goes by them as before', async () => {
      await done({ piece: SHORT, profile: PIANOS })
      const text = await done({ from: 'short', ...softer(1), profile: 'None' })
      expect(evened(text)).toBe(said('short@2'))
      expect(besideIn(await done({ from: 'short@1' }))).toBe(PIANOS)
      expect(besideIn(await done({ from: 'short@2', ...softer(2) }))).toBe(EVEN)
    })

    it('says nothing where that is as it was, where they were forgotten and where it cannot be kept', async () => {
      const calls: readonly JsonObject[] = [
        { piece: SHORT, profile: 'none' },
        { from: 'short', profile: 'none' },
        { from: 'short', ...softer(1), profile: 'none' },
      ]
      for (const args of calls) {
        expect(evened(await done(args)), JSON.stringify(args)).toBeUndefined()
      }
      await done({ from: 'short', profile: PIANOS })
      const kept = host
      const isFull = (): Promise<never> => Promise.reject(new Error('The disk is full.'))
      host = { ...host, records: { ...records, keep: isFull } }
      const unkept = await done({ from: 'short', profile: 'none' })
      expect(evened(unkept)).toBeUndefined()
      expect(unkept).toContain('could not be kept, so the next version has to name it again.')
      host = kept
      await records.drop('profiles', PIANOS)
      expect(evened(await done({ from: 'short', profile: 'none' }))).toBeUndefined()
    })
  })

  it('is read beside none where the version that it is changed from was not, though a newer one was', async () => {
    await done({ piece: SHORT })
    await done({ from: 'short', ...softer(1), profile: PIANOS })
    expect(besideIn(await done({ from: 'short@1', ...softer(2) }))).toBe(EVEN)
  })

  it('is told beside what it was itself read beside, where a change comes to one that is there', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    await done({ from: 'short', ...softer(1), profile: GUITARS })
    const text = await done({ from: 'short@1', ...softer(1) })
    expect(text).toMatch(/^It is the same as short@2, so nothing was made\./)
    expect(besideIn(text)).toBe(GUITARS)
    expect(besideIn(await done({ from: 'short', ...softer(2) }))).toBe(GUITARS)
  })

  it('is told beside what the change was to, where one that is there was never read beside any', async () => {
    await done({ piece: SHORT })
    await done({ from: 'short', ...softer(1) })
    await done({ from: 'short@1', profile: PIANOS })
    const text = await done({ from: 'short@1', ...softer(1) })
    expect(text).toMatch(/^It is the same as short@2, so nothing was made\./)
    expect(besideIn(text)).toBe(PIANOS)
    expect(besideIn(await done({ from: 'short', ...softer(2) }))).toBe(PIANOS)
  })

  it('is measured beside what it goes by, and to measure it beside another changes nothing of that', async () => {
    await done({ piece: SHORT })
    expect(await measured({ profile: PIANOS })).toBe(PIANOS)
    expect(await measured({})).toBe(EVEN)
    expect(besideIn(await done({ from: 'short', ...softer(1) }))).toBe(EVEN)
    await done({ from: 'short', profile: PIANOS })
    expect(await measured({})).toBe(PIANOS)
    expect(await measured({ profile: 'none' })).toBe(EVEN)
    expect(await measured({ profile: GUITARS })).toBe(GUITARS)
    expect(besideIn(await done({ from: 'short', ...softer(2) }))).toBe(PIANOS)
    expect(await measured({})).toBe(PIANOS)
  })

  it('is read beside an even mix while they are forgotten, and beside them again once there are any of that name', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    await records.drop('profiles', PIANOS)
    const said =
      'The profile "late pianos" was forgotten, so this is read beside an even mix until there is one of that name again. "profile" in make_music names another one, or "none".'
    // It is said of each of them for as long as that is so.
    for (const args of [{ from: 'short@1', ...softer(1) }, { from: 'short@1' }]) {
      for (const text of [await done(args), await done({ from: 'short' })]) {
        expect(text.split('\n')).toContain(said)
        expect(besideIn(text)).toBe(EVEN)
      }
    }
    await keep('Late Pianos', 10)
    expect(besideIn(await done({ from: 'short@1' }))).toBe('Late Pianos')
    const text = await done({ from: 'short@2', ...softer(2) })
    expect(text).not.toContain('forgotten')
    expect(besideIn(text)).toBe('Late Pianos')
    await records.drop('profiles', 'Late Pianos')
    await done({ from: 'short@3', profile: 'none' })
    expect(await done({ from: 'short', ...softer(3) })).not.toContain('forgotten')
  })

  it('goes by them whatever the capitals and signs of the name that asks for them', async () => {
    expect(besideIn(await done({ piece: SHORT, profile: ' LATE-pianos' }))).toBe(PIANOS)
    // It is kept for what was sent, and for what was made of that.
    const kept = [{ profile: PIANOS }, { profile: PIANOS }]
    expect((await records.all('beside')).map(({ record }) => record)).toEqual(kept)
    expect(besideIn(await done({ from: 'short', ...softer(1) }))).toBe(PIANOS)
  })

  it('is not made where no recordings are called so, and says how those that there are are called', async () => {
    const { text, failed } = await call({ piece: SHORT, profile: 'loud guitar' })
    expect(failed).toBe(true)
    expect(text).toContain('There is no profile "loud guitar".')
    // The one that was most likely meant comes first.
    expect(text).toContain('"loud guitars" and "late pianos"')
    expect(jobs).toEqual([])
    // It is a draft like any other that has a mistake, and only the name is sent again.
    expect(text).toMatch(/^Nothing was made: one thing is wrong\.\n- profile: There is no profile /)
    const again =
      'It is kept as short@draft. Send only what puts it right: {"from": "short@draft", "profile": "…"}'
    expect(text.split('\n').at(-1)).toBe(again)
    expect(besideIn(await done({ from: 'short@draft', profile: GUITARS }))).toBe(GUITARS)

    // A version that was to be read beside others stays with what the one before it goes by.
    const change = await call({ from: 'short', ...softer(1), profile: 'loud guitar' })
    expect([change.failed, change.text.split('\n').at(-1)]).toEqual([true, again])
    expect(besideIn(await done({ from: 'short@draft' }))).toBe(GUITARS)
    // Where more is wrong all of it is told at once, and where nothing is sent there is nothing to keep.
    const more = await call({ piece: wrong, profile: 'loud guitar' })
    expect(more.text).toMatch(
      /^Nothing was made: 2 things are wrong\.\n- profile: .*\n- sections\.A/,
    )
    expect(more.text).toContain(
      ', and null for a field that should not be there: {"from": "short@draft", "change": {…}, "profile": "…"}',
    )
    expect((await call({ from: 'short', profile: 'loud guitar' })).text).toMatch(
      /^profile: There is no profile "loud guitar"\. .* stands for an even mix\.$/,
    )
  })

  it('asks for their name alone where nothing else is wrong, also once a sound was rejected', async () => {
    const right = 'Send only what puts it right: {"from": "short@draft", "profile": "…"}'
    const calls: readonly JsonObject[] = [
      { piece: SHORT, profile: 'loud guitar' },
      { piece: { ...SHORT, profile: PIANOS } },
    ]
    const lasts = async () => {
      const all: string[] = []
      for (const args of calls) all.push((await call(args)).text.split('\n').at(-1) ?? '')
      return all
    }
    const before = await lasts()
    expect(before).toEqual(calls.map(() => `It is kept as short@draft. ${right}`))
    // It plays none of these.
    await callTool(keepVerdict, { reject: ['string-bass'] }, host)
    expect(await lasts()).toEqual(before)
    // What else is wrong is asked for as before.
    const { text } = await call({ piece: wrong, profile: 'loud guitar' })
    expect(text).toContain('{"from": "short@draft", "change": {…}, "profile": "…"}')
  })

  it('asks for another sound beside their name where it plays one that was rejected', async () => {
    const lines = async () => {
      const { text } = await call({ piece: SHORT, profile: 'loud guitar' })
      expect(text).toContain('Nothing was made: one thing is wrong.\n- profile: ')
      return text.split('\n')
    }
    const right = (fields: string): string =>
      `It is kept as short@draft. Send only what puts it right: {"from": "short@draft", ${fields}}`
    // One that cannot be read is told of, and asks for nothing else in the piece.
    await records.keep('rejections', 'by hand', { form: 1 })
    const unread = await lines()
    expect(unread.join('\n')).toContain('1 rejection does not count here')
    expect(unread.at(-1)).toBe(right('"profile": "…"'))
    await callTool(keepVerdict, { reject: ['felt-piano'] }, host)
    const played = await lines()
    expect(played.join('\n')).toContain('\nTake another in its place.')
    expect(played.at(-1)).toBe(right('"change": {…}, "profile": "…"'))
  })

  it('is kept as well where the recordings it names cannot be read, and says why', async () => {
    const [later, cut] = [
      'The profile "late pianos" cannot be read here: a later live-mix wrote it, or it was changed by hand. Update this one, or forget the profile and make it again.',
      '"/home/me/.live-mix/profiles/late.json" cannot be understood.',
    ]
    const { get } = records
    for (const why of [later, cut]) {
      await records.keep('profiles', PIANOS, { format: 2 })
      records.get = (kind, name) =>
        why === cut && name === PIANOS ? Promise.reject(new Error(cut)) : get(kind, name)
      const { text, failed } = await call({ piece: SHORT, profile: PIANOS })
      expect(failed).toBe(true)
      expect(text.split('\n').slice(0, 2)).toEqual([
        'Nothing was made: one thing is wrong.',
        `- profile: ${why}`,
      ])
      expect(text).toContain('\nIt is kept as short@draft. ')
      expect(besideIn(await done({ from: 'short@draft', profile: GUITARS }))).toBe(GUITARS)
      // Where nothing new is sent, that alone is said, and it is the same wherever a profile is named.
      for (const [tool, args] of [
        [makeMusic, { from: 'short', profile: PIANOS }],
        [measureAudio, { of: 'short', profile: PIANOS }],
      ] as const) {
        const refused = await callTool(tool, args, host)
        expect([refused.failed, refused.text]).toEqual([true, `profile: ${why}`])
      }
    }
  })

  it('is told where that is said, where it was written inside of the piece or of a change to it', async () => {
    const [inPiece, inChange] = [
      await call({ piece: { ...SHORT, profile: PIANOS } }),
      await (async () => {
        await done({ piece: SHORT, profile: GUITARS })
        return call({
          from: 'short',
          change: { ...(softer(1).change as JsonObject), profile: PIANOS },
        })
      })(),
    ]
    const right = 'Send only what puts it right: {"from": "short@draft", "profile": "…"}'
    for (const [{ text, failed }, said] of [
      [inPiece, 'piece.profile: goes beside "piece", and not inside "piece"'],
      [inChange, 'change.profile: goes beside "from", and not inside "change"'],
    ] as const) {
      expect(failed, text).toBe(true)
      expect(text.split('\n').slice(0, 2)).toEqual([
        'Nothing was made: one thing is wrong.',
        `- ${said}`,
      ])
      expect(text.split('\n').at(-1)).toBe(`It is kept as short@draft. ${right}`)
    }
    const text = await done({ from: 'short@draft', profile: PIANOS })
    expect(text).toMatch(/^short@2 is made\./)
    expect(besideIn(text)).toBe(PIANOS)
    // A change that is nothing else is answered with the call that was meant.
    const { text: alone } = await call({ from: 'short', change: { profile: GUITARS } })
    expect(alone).toBe(
      'change.profile: goes beside "from", and not inside "change": {"from":"short","profile":"loud guitars"}',
    )
    // With null it is taken away, as anything else that is not there.
    expect(await done({ from: 'short', change: { profile: null } })).toMatch(/^It is the same as/)
    // A sound effect goes by none, and has no such field beside its recipe either.
    const sound = { title: 'Knock', profile: PIANOS }
    expect((await callTool(makeSound, { sound }, host)).text).toMatch(/^- profile: .*$/m)
  })

  it('that has a mistake is read beside them once the mistake is put right', async () => {
    expect((await call({ piece: wrong, profile: PIANOS })).failed).toBe(true)
    // It can also be sent whole again, in the place of the one that has the mistake.
    const whole = { ...SHORT, title: 'Whole' }
    expect((await call({ piece: { ...wrong, title: 'Whole' }, profile: GUITARS })).failed).toBe(
      true,
    )
    expect(besideIn(await done({ from: 'whole@draft', piece: whole }))).toBe(GUITARS)
    expect(besideIn(await done({ from: 'short@draft', ...mended }))).toBe(PIANOS)
    // One that was written anew under its title says nothing of it, and the version before does.
    expect((await call({ piece: { ...wrong, tempo: 230 } })).failed).toBe(true)
    expect(besideIn(await done({ from: 'short@draft', ...mended }))).toBe(PIANOS)
    // A change that goes wrong is to be read beside what the version before it was.
    const change = { sections: wrong.sections, tempo: 220 }
    expect((await call({ from: 'short@1', change })).failed).toBe(true)
    await done({ from: 'short@1', ...softer(1), profile: GUITARS })
    expect(besideIn(await done({ from: 'short@draft', ...mended }))).toBe(PIANOS)
    // And so is one that was only looked at, whether it is made as it is or changed first.
    for (const args of [{}, softer(3)]) {
      await done({ from: 'short@1', ...softer(2), profile: 'none', check: true })
      expect(besideIn(await done({ from: 'short@draft', ...args }))).toBe(EVEN)
    }
  })

  it('that takes longer than a call waits is told beside what was asked', async () => {
    let open = (): void => undefined
    const gate = new Promise<void>((resolve) => (open = resolve))
    const run = ((...its) => gate.then(() => counting.run(...its) as unknown)) as Workers['run']
    host = { ...host, making: new Making(5), workers: { width: 1, run } }
    const [plainly, besides] = [{ from: 'short@draft' }, { from: 'short@draft', profile: GUITARS }]
    const { text } = await call({ piece: SHORT, profile: PIANOS })
    const first = JSON.stringify({ from: 'short@draft', profile: PIANOS })
    expect(text).toContain(`${first} and nothing else`)
    expect(makeMusic.description).toContain('{"from":"harbour-at-six@draft"} waits for the rest')
    expect((await call(plainly)).text).toContain(`${JSON.stringify(plainly)} and nothing else`)
    expect((await call(besides)).text).toContain(`${JSON.stringify(besides)} and nothing else`)
    open()
    const told = async (args: JsonObject): Promise<string | undefined> => {
      let said = ''
      do said = await done(args)
      while (said.includes('is being made'))
      return besideIn(said)
    }
    expect(await told(plainly)).toBe(PIANOS)
    expect(await told(besides)).toBe(GUITARS)
  })

  it('goes by what was asked where nobody comes back for it, and so does what is made from it', async () => {
    /** Has it made by a call that does not wait for it, and by nobody who asks for it after that. */
    const left = async (args: JsonObject, name: string): Promise<void> => {
      let open = (): void => undefined
      const gate = new Promise<void>((resolve) => (open = resolve))
      const run = ((...its) => gate.then(() => counting.run(...its) as unknown)) as Workers['run']
      const busy = { ...host, making: new Making(5), workers: { width: 1, run } }
      expect((await callTool(makeMusic, args, busy)).text).toContain('is being made')
      open()
      const isThere = async () => expect(await host.works.open(name)).toHaveProperty('work')
      await vi.waitFor(isThere, { timeout: 20_000 })
    }
    await left({ piece: SHORT, profile: PIANOS }, 'short@1')
    expect(await measured({ of: 'short@1' })).toBe(PIANOS)
    await left({ from: 'short@1', ...softer(1) }, 'short@2')
    expect(await measured({ of: 'short@2' })).toBe(PIANOS)
  })

  it('is told beside what each call named, where two want it at once', async () => {
    const answers = await Promise.all(
      [PIANOS, GUITARS].map((profile) => call({ piece: SHORT, profile })),
    )
    expect(answers.map(({ text }) => besideIn(text))).toEqual([PIANOS, GUITARS])
    for (const { text } of answers) expect(text).toMatch(/^short@1 is made\./)
    expect(jobs.filter((job) => job === 'measure')).toHaveLength(1)
  })

  /** What a text says is different from the first version. */
  const since = (text: string): string | undefined => /^since short@1: .*$/m.exec(text)?.[0]

  it('is kept with the report it has by itself, and its figures move by as much', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    const beside = since(await done({ from: 'short', ...softer(6) }))
    const found = await host.works.open('short@1')
    expect('work' in found && found.work.report).toEqual(plain)
    host = hostOf()
    await done({ piece: SHORT })
    const evenly = since(await done({ from: 'short', ...softer(6) }))
    expect(beside).toContain('"bass" -')
    // Only what is worth a look is another thing beside each.
    expect(evenly).toContain('; no longer worth a look: narrow; worth a look now: lopsided; ')
    expect(evenly?.replace(/ (no longer worth a look|worth a look now): \w+;/g, '')).toBe(beside)
  })

  it('says what of it came to lie among them since the version before, and what left them', async () => {
    const at = (loudness: number): JsonObject => ({ change: { mix: { loudness } } })
    await done({ piece: SHORT })
    // The one before is read beside what this one is, also where nobody had asked for that then.
    expect(since(await done({ from: 'short', ...at(-12), profile: GUITARS }))).toContain(
      '; no longer outside: loudness; ',
    )
    expect(await done({ from: 'short', ...at(-15) })).toMatch(
      /^since short@2: .*; outside now: loudness; /m,
    )
    expect(since(await done({ from: 'short@1', ...at(-13), profile: 'none' }))).not.toContain(
      'outside',
    )
  })

  it('has the report that was told of it for whoever asks, and that asking changes nothing', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    const found = await host.works.open('short')
    if (!('work' in found)) throw new Error('The piece is not there.')
    expect((await asTold(found.work, host)).profile).toMatchObject({ title: PIANOS, of: 2 })
    expect(await asTold(found.work, {})).toEqual(plain)
    await records.drop('profiles', PIANOS)
    expect(await asTold(found.work, host)).toEqual(plain)
    await keep(PIANOS, 10, 10)
    expect((await asTold(found.work, host)).profile).toMatchObject({ title: PIANOS, of: 2 })
  })

  it('is made and told also where nothing can be read or written beside it', async () => {
    const denied = (): Promise<never> => Promise.reject(new Error('The folder is closed.'))
    host = { ...host, records: { ...records, get: denied, keep: denied } }
    // What is all new goes by nothing. Of what is there nobody can say that, and it is told.
    for (const [args, count] of [
      [{ piece: SHORT }, 0],
      [{ from: 'short' }, 1],
      [{ from: 'short', ...softer(1) }, 1],
    ] as const) {
      const text = await done(args)
      expect(besideIn(text)).toBe(EVEN)
      expect(text.split('The folder is closed.')).toHaveLength(count + 1)
    }
    host = { ...host, records: { ...records, keep: denied } }
    const text = await done({ from: 'short', ...softer(2), profile: PIANOS })
    expect(besideIn(text)).toBe(PIANOS)
    expect(text).toMatch(/\n.*could not be kept, .*next version.* The folder is closed\.\n/)
  })

  it('that takes them over from the version before it is read beside them where that cannot be kept, and says so', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    const isFull = (): Promise<never> => Promise.reject(new Error('The disk is full.'))
    host = { ...host, records: { ...records, keep: isFull } }
    const unkept =
      'What this is read beside could not be kept, so the next version has to name it again. The disk is full.'
    const text = await done({ from: 'short', ...softer(1) })
    expect(besideIn(text)).toBe(PIANOS)
    expect(text.split('\n')).toContain(unkept)
    // The next one finds nothing kept of it, so it is read beside an even mix, unless they are named.
    expect(besideIn(await done({ from: 'short', ...softer(2) }))).toBe(EVEN)
    expect(besideIn(await done({ from: 'short', ...softer(3), profile: PIANOS }))).toBe(PIANOS)
    // It is said of a draft as well, whether it has a mistake or was only looked at.
    const draft = await call({ from: 'short@1', change: { sections: wrong.sections } })
    expect(draft.failed).toBe(true)
    const looked = await done({ from: 'short@1', ...softer(4), check: true })
    for (const said of [draft.text, looked]) expect(said.split('\n')).toContain(unkept)
  })

  it('is read beside an even mix while they cannot be read, and beside them again after that', async () => {
    await done({ piece: SHORT, profile: PIANOS })
    const before = (await records.get('profiles', PIANOS)) ?? {}
    await records.keep('profiles', PIANOS, { ...before, format: 2 })
    const text = await done({ from: 'short', ...softer(1) })
    expect(text).toMatch(/\nThe profile "late pianos" cannot be read here: .*even mix\.\n/)
    expect(besideIn(text)).toBe(EVEN)
    // A call that names them makes nothing: whoever asks for them can see to it first.
    expect((await call({ from: 'short', ...softer(2), profile: PIANOS })).failed).toBe(true)
    await records.keep('profiles', PIANOS, before)
    expect(besideIn(await done({ from: 'short@2', ...softer(3) }))).toBe(PIANOS)
  })

  it('is made as ever where nothing is kept, and is refused with a profile', async () => {
    host = { ...host, records: undefined }
    // No name puts that right, so there is nothing to be sent again but the piece without one.
    const { text, failed } = await call({ piece: SHORT, profile: PIANOS })
    expect(failed, text).toBe(true)
    expect(text).toBe('profile: nothing is kept here, so there is none. Leave it out.')
    expect(jobs).toEqual([])
    expect(besideIn(await done({ piece: SHORT, profile: 'none' }))).toBe(EVEN)
    expect(besideIn(await done({ from: 'short', ...softer(1) }))).toBe(EVEN)
  })
})
