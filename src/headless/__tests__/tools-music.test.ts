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
import { inline, type Workers } from '../jobs'
import { type Report } from '../report'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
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
  it('makes what its description shows, with nothing to mend, and then the change it shows', async () => {
    const [piece, change] = examples
    expect(examples).toHaveLength(2)
    expect(makeMusic.description.indexOf(JSON.stringify(piece))).toBeLessThan(400)

    const first = await call({ piece })
    expect(first.text).toMatch(/^harbour-at-six@1 is made\.\n/)
    expect(first.text).not.toContain('mended')
    expect(first.text).toMatch(
      /Harbour at six: no problem found\. 2\d\.\d s, 8 bars, 84 BPM, D minor/,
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

  it('says what a piece is made of where a text stands in the place of one', async () => {
    const { text } = await call({ piece: 'a song about rain' })
    expect(text).toMatch(/^make_music was not run:\n- "piece": expected object, got string\. /)
    expect(text).toContain('{"title": "…", "parts": {…}, "sections": {…}}')
  })

  it('tells what a piece comes to with nothing rendered', async () => {
    const { text } = await call({ piece: SHORT, check: true })
    expect(text).toContain('It was only checked, and nothing was made.')
    expect(text).toContain('Short: 1.0 s, 1 bar, 240 BPM')
    expect(jobs).toEqual([])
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
    expect(await ask()).toMatch(/^door@2 is made\./)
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
    expect(await kit()).toMatch(/^kit@2 is made\./)
    expect(await kit()).toMatch(/^It is the same as kit@2, so nothing was made\./)
    // A part goes into the mix as what its sound is.
    await library.correct(snare, { by: 'person', family: 'bass' })
    expect(await alone()).toMatch(/^alone@2 is made\./)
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
    expect((await call({ from: 'short' })).text).toContain('nothing has been made yet')
  })
})
