// Sounds heard side by side through the tool: that each is heard as a piece
// would play it, all of them equally loud and none of them held down, that a
// person can tell them apart by number, and that whatever a search answers with
// can be sent as it stands. Nobody listens here. The files are measured.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LoudnessAnalyzer } from '../../core/analysis/loudness'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { FACTORY_PRESETS, loadFactoryPacks } from '../../dsp/factory'
import {
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { inline, type Jobs, type Workers } from '../jobs'
import { readTrial } from '../listening/kept'
import { type IsOut, passageFor } from '../listening/passages'
import { HeldRenders, type PartSound, type Role } from '../piece'
import { checkPiece } from '../piece/check'
import { renderPiece } from '../piece/render'
import { shelfSound } from '../piece/shelf'
import { asItComes, bankSound } from '../piece/sounds'
import { clock } from '../report/say'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { Making } from '../tools/making'
import { measureAudio } from '../tools/measure-audio'
import { readRejections, type SaidOfSounds } from '../tools/rejections'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { type KeptWork } from '../tools/works'
import { finderOf } from './piece-support'
import { readAssetsFromSource } from './support'
import { type Filed, filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
readAssetsFromSource()

// --- A person's own sounds, all made here -------------------------------------------------------

const mono = (channel: Float32Array): PlanarAudio => ({ channels: [channel], sampleRate: RATE })

const SNARE = filed(
  'Kit/Snare Crisp.wav',
  mono(
    laid(0.3, [
      [0, tick(0.25)],
      [0, thump(260, 180, 0.15), 0.4],
    ]),
  ),
)
const HAT = filed('Kit/Hat Thin.wav', mono(tick(0.06, 0.5, 5)))
const RAIN = filed('Field/Rain On A Roof.wav', mono(noise(5, 0.2, 9)))
/** One sample that stands alone in half a second of silence: nothing has peaks further over its loudness. */
const CLICK = filed('Kit/Click Dry.wav', mono(laid(0.5, [[0.01, Float32Array.of(0.9)]])))
const NOTHING = filed('Kit/Snare Muted.wav', mono(new Float32Array(RATE / 4)))
/** Two bars of a beat with a low drum on one and three and a snare on two and four, which can go on in silence after them. */
const beatAt = (bpm: number, name = 'Break', restSec = 0) => {
  const beat = 60 / bpm
  const hits = Array.from({ length: 8 }, (_, at) =>
    at % 2 === 0
      ? ([at * beat, thump(150, 50, 0.3)] as const)
      : ([at * beat, tick(0.2, 0.6, 7)] as const),
  )
  return filed(`Loops/${name} ${bpm}bpm loop.wav`, mono(laid(8 * beat + restSec, hits)))
}
const SLOW = beatAt(90)
const FAST = beatAt(140)
/** Three notes of an instrument that has no others. */
const CELLO = [48, 52, 55].map((note, index) =>
  filed(
    `Small Cello/Cello ${['C3', 'E3', 'G3'][index]}.wav`,
    mono(shaped(tone(2, hertz(note), harmonics(1, 5)), dying(4))),
  ),
)
const DULL = filed('Low/Organ Dull C3.wav', mono(shaped(tone(2, hertz(48), [[1, 0.5]]), dying(6))))
const DISK = {
  '/home/me/Sounds': [SNARE, HAT, RAIN, CLICK, NOTHING, SLOW, FAST, ...CELLO, DULL],
}
/** What is said of a sound stands in the library, so each test has one of its own. */
let LIBRARY = libraryOf(DISK)
beforeEach(() => {
  LIBRARY = libraryOf(DISK)
})

const idOf = ({ found }: { readonly found: { readonly id: string } }): string => found.id

/** The instrument that the names of the three notes make. */
async function celloIn(library: ToolLibrary): Promise<string> {
  const { hits } = await library.search({ text: 'cello', type: 'instrument', limit: 1 })
  return hits[0].entry.id
}

// --- A trial ------------------------------------------------------------------------------------

interface Tried {
  readonly number: number
  readonly id: string
  readonly preset?: string
  readonly name: string
  readonly from: number
  readonly to: number
}

const call = (args: JsonObject, host: ToolHost, run?: ToolRun): Promise<ToolAnswer> =>
  callTool(trySounds, args, host, run)

const hostWith = (over: Partial<ToolHost> = {}): ToolHost => hostOf({ library: LIBRARY, ...over })

/** What a host opens that lies in no library, by its place. */
function withFiles(files: ReadonlyMap<string, Filed>) {
  const at = (place: string): Promise<Filed> => {
    const file = files.get(place)
    return file ? Promise.resolve(file) : Promise.reject(new Error(`There is no "${place}".`))
  }
  return {
    hearFile: async (place: string) => (await at(place)).found,
    openFile: async (place: string) => {
      const { audio } = await at(place)
      if (!audio) throw new Error(`"${place}" has no samples.`)
      return audio
    },
  } satisfies Partial<ToolHost>
}

/** Says no to sounds, or takes that back, as it is passed on in a person's words. */
async function say(host: ToolHost, said: Partial<SaidOfSounds>): Promise<void> {
  const read = await readRejections({ when: '2031-04-05T06:07:08Z', ...said }, host)
  if ('wrong' in read) throw new Error(read.wrong.join('\n'))
  await read.keep()
}

/** A trial as whoever speaks of it finds it. */
async function workNamed(name: string, { works }: ToolHost) {
  const found = await works.open(name)
  if (!('work' in found)) throw new Error(`there is no ${name}`)
  return found.work
}

/** What came of a trial: its text, the sounds in it and its samples. */
async function trialOf(args: JsonObject, host: ToolHost = hostWith()) {
  const answer = await call(args, host)
  if (answer.failed || !answer.data) throw new Error(answer.text)
  const { name, sounds } = answer.data as unknown as { name: string; sounds: Tried[] }
  const [audio] = await host.works.audio(name)
  return { text: answer.text, name, sounds, audio }
}

/** The lines of an answer about what was rejected and is played all the same. */
const rejectedIn = (text: string): string[] =>
  text.split('\n').flatMap((line) => /^- (.* was rejected.*)$/.exec(line)?.[1] ?? [])

/** The line of an answer about a number. */
const lineOf = (text: string, number: number): string =>
  text.split('\n').find((line) => line.startsWith(`${number}. `)) ?? ''

/** What an answer says of who plays along with the sounds that are tried. */
const alongIn = (text: string): string[] =>
  text.split('\n').filter((line) => / plays? along/.test(line))

const between = ({ channels, sampleRate }: PlanarAudio, from: number, to: number): PlanarAudio => ({
  channels: channels.map((channel) =>
    channel.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate)),
  ),
  sampleRate,
})

/** How loud a sound is by the meter of the engine, in LUFS, and its highest peak, in dBTP. */
function metered({ channels, sampleRate }: PlanarAudio): { loudness: number; peak: number } {
  const meter = new LoudnessAnalyzer(sampleRate)
  meter.process(channels[0], channels[1] ?? channels[0])
  return {
    loudness: meter.integrated,
    peak: 20 * Math.log10(meter.read().maxTruePeak),
  }
}

const highestOf = ({ channels }: PlanarAudio): number =>
  channels.reduce(
    (most, channel) => channel.reduce((peak, x) => Math.max(peak, Math.abs(x)), most),
    0,
  )

/** The passage of a sound as a piece makes it, so soft that nothing in it could be held down. */
async function passageOf(sound: PartSound, as: Role, isOut?: IsOut): Promise<PlanarAudio> {
  const passage = passageFor({ sound }, as, {}, isOut)
  if ('wrong' in passage) throw new Error(passage.wrong)
  const { piece } = await checkPiece(passage.document, { finder: finderOf(sound) })
  if (!piece) throw new Error('its passage is no piece')
  return (await renderPiece({ ...piece, mix: { ...piece.mix, loudness: -70 } })).audio
}

/** How far one sound is from another that is only turned up or down, in dB under it. */
function apartFrom(one: PlanarAudio, other: PlanarAudio): number {
  let both = 0
  let its = 0
  let own = 0
  one.channels.forEach((channel, side) => {
    const against = other.channels[side]
    channel.forEach((x, i) => {
      both += x * against[i]
      its += against[i] ** 2
      own += x ** 2
    })
  })
  const gain = both / its
  let left = 0
  one.channels.forEach((channel, side) => {
    const against = other.channels[side]
    channel.forEach((x, i) => (left += (x - gain * against[i]) ** 2))
  })
  return 10 * Math.log10(left / own)
}

/** What was kept: the names and versions of all that a host made. */
const keptIn = async ({ works }: ToolHost): Promise<string[]> =>
  (await works.all()).map(({ name, versions }) => `${name}@${versions.join(',')}`)

/** Workers that say which jobs they were given. */
function counting(): { readonly workers: Workers; readonly jobs: string[] } {
  const jobs: string[] = []
  const workers: Workers = {
    width: 2,
    run: (name, input, run) => {
      jobs.push(
        `${name} ${JSON.stringify(input, (_, value: unknown) =>
          value instanceof Float32Array ? value.length : value,
        )}`,
      )
      return inline.run(name, input, run)
    },
  }
  return { workers, jobs }
}

// --- What is heard -------------------------------------------------------------------------------

describe('a trial of a snare, a hat and rain', () => {
  const host = hostWith()
  const made = trialOf({ sounds: [idOf(SNARE), 'Hat Thin', 'Rain On A Roof'] }, host)

  it('is kept as one file under what its sounds are heard as, which the first of them says', async () => {
    const { name, text } = await made
    expect(name).toBe('trial-of-snares@1')
    expect(text).toContain('trial-of-snares@1 is made: 3 sounds heard as snare')
    const found = await host.works.open(name)
    const work = 'work' in found ? found.work : undefined
    expect(work).toMatchObject({ kind: 'trial', title: 'Trial of snares', variations: 1 })
    expect(work && readTrial(work)).toMatchObject({
      ...{ title: 'Trial of snares', as: 'snare' },
      sounds: [
        { number: 1, id: idOf(SNARE), name: 'Snare Crisp' },
        { number: 2, id: idOf(HAT), name: 'Hat Thin' },
        { number: 3, id: idOf(RAIN), name: 'Rain On A Roof' },
      ],
    })
  })

  it('says of each when it begins, and there it does, after silence', async () => {
    const { audio, sounds, text } = await made
    expect(sounds.map(({ number }) => number)).toEqual([1, 2, 3])
    for (const { number, from, to } of sounds) {
      expect(highestOf(between(audio, from - 0.4, from))).toBe(0)
      // A snare is struck on the second beat of a bar, and its passage begins with the first. Rain is there at once.
      const begins = number === 3 ? from : from + 60 / 88
      expect(highestOf(between(audio, from, begins - 0.01))).toBe(0)
      expect(highestOf(between(audio, begins - 0.01, begins + 0.1))).toBeGreaterThan(0.001)
      expect(to - from).toBeGreaterThan(8)
      expect(highestOf(between(audio, to, to + 0.2))).toBe(0)
      // Whoever begins at the time that is told hears all of it.
      const clock = `0:${String(Math.floor(from)).padStart(2, '0')}`
      expect(lineOf(text, number)).toContain(`from ${clock}`)
    }
  })

  it('says of none that it is not heard, since each of them is', async () => {
    expect((await made).text).not.toContain('not heard')
  })

  it('has all of them equally loud, within half a decibel', async () => {
    const { audio, sounds, text } = await made
    const loud = sounds.map(({ from, to }) => metered(between(audio, from, to)).loudness)
    expect(Math.max(...loud) - Math.min(...loud)).toBeLessThan(0.5)
    // It lies more than ten under what a piece is finished at, so the person is asked to turn it up.
    const [, told] =
      / All are equally loud, at (\S+) LUFS, and none .*? down\. That is soft, so ask .+\.$/m.exec(
        text,
      ) ?? []
    for (const each of loud) expect(each).toBeCloseTo(Number(told), 0)
  })

  it('says once who plays along with all of them, since a person hears those too', async () => {
    const { text } = await made
    expect(alongIn(text)).toEqual([
      'From the middle of each place the bass and the piano play along, the same each time.',
    ])
    expect(text).toContain(
      'Give the person the file with the names by their numbers, say who else is heard, and ask which they like',
    )
  })

  it('is as loud as it can be with no peak held down', async () => {
    const { audio, sounds } = await made
    const { peak } = metered(audio)
    expect(peak).toBeLessThanOrEqual(-1)
    expect(peak).toBeGreaterThan(-1.2)
    for (const { id, from, to } of sounds) {
      const found = await shelfSound(LIBRARY, id)
      if (!found || !('sound' in found)) throw new Error(`there is no ${id}`)
      const alone = await passageOf(found.sound, 'snare')
      const heard = between(audio, from, to)
      expect(heard.channels[0]).toHaveLength(alone.channels[0].length)
      // A limiter would have bent it. What one gain leaves over is the last digit of each sample.
      expect(apartFrom(heard, alone)).toBeLessThan(-100)
    }
  })

  it('chooses none, and tells what to ask the person and where what they say goes', async () => {
    const { text } = await made
    expect(text).toContain('keep_verdict')
    expect(text).toContain('"of":"trial-of-snares@1"')
    expect(text).toContain('"liked":["…"]')
    expect(text).toMatch(/nobody has/i)
    expect(text).not.toMatch(/!|\b(best|better|good|great|nice|recommend\w*|winner)\b/i)
  })
})

describe('what is said of each', () => {
  it('has its notes moved by whole octaves where it has a small range, and all are played', async () => {
    const cello = await celloIn(LIBRARY)
    const { text } = await trialOf({ sounds: [cello, 'felt-piano'], as: 'chords' })
    expect(lineOf(text, 1)).toContain(`${cello} "Cello"`)
    expect(lineOf(text, 1)).toMatch(
      /It has \w+ to \w+, so .*notes.* (are moved by whole octaves|are left out)/,
    )
    expect(lineOf(text, 2)).not.toContain('octave')
  })

  it('is what was found of it, and nothing of what only plays under it', async () => {
    const { text } = await trialOf({ sounds: ['Snare Muted', 'Snare Crisp', 'Organ Dull C3'] })
    // The bass comes in before the bar, while the sound that is tried still has its own.
    expect(lineOf(text, 1)).toBe(
      `1. ${idOf(NOTHING)} "Snare Muted", from 0:00. It plays and makes no sound that can be heard.`,
    )
    expect(lineOf(text, 2)).not.toContain('makes no sound')
    expect(text).not.toContain('"it"')
    for (const other of ['"bass"', '"chords"', '"pad"', '"drums"']) {
      expect(lineOf(text, 1) + lineOf(text, 2)).not.toContain(other)
    }
  })

  it.each<Role>(['chords', 'pluck', 'bass', 'effect'])(
    'is nothing of what comes in before the bar, or a little before its beat, under one heard as %s',
    async (as) => {
      const { text } = await trialOf({ sounds: ['Snare Muted'], as })
      expect(lineOf(text, 1)).toMatch(/It plays and makes no sound that can be heard\.$/)
    },
  )

  it('tells of notes that rub with the rest, by the time they have in the file', async () => {
    // Both names say C major. The notes of the second loop lie a half step over the key of its name.
    const loops = [0, 1].map((over) => {
      const chord = [60, 64, 67].map((note) =>
        shaped(tone(1.95, hertz(note + over), harmonics(1, 5)), dying(1.5)),
      )
      const each = [0, 2, 4, 6].flatMap((at) => chord.map((sound) => [at, sound, 0.2] as const))
      return filed(`Loops/${over ? 'Wrong' : 'Right'} Keys 120bpm C maj.wav`, mono(laid(8, each)))
    })
    const host = hostWith({ library: libraryOf({ '/home/me/Sounds': loops }) })
    const asked = { sounds: loops.map(idOf), as: 'chords', tempo: 120, key: 'C major' }
    const { text, sounds } = await trialOf(asked, host)
    expect(lineOf(text, 1)).not.toContain('rubs')
    // Each is alone for two bars of two seconds, and the bass plays its C from the third one on.
    const [at, other] = [6, 4].map((sec) => clock(Math.floor(sounds[1].from + sec)))
    expect(lineOf(text, 2)).toMatch(
      new RegExp(
        `It rubs with the bass: C#4 beside C2, .* for [\\d.]+ beats where the others play, at ${at}, and in 1 more place: where the others play, at ${other}\\.`,
      ),
    )
  })

  it('tells how far its balance is from an even one, where that is far', async () => {
    const organ = shaped(tone(2, hertz(64), [[1, 0.5]]), dying(6))
    const hissing = laid(2, [
      [0, organ],
      [0, noise(2, 0.05, 4)],
    ])
    const own = [
      DULL,
      HAT,
      filed('Low/Organ Dull E4.wav', mono(organ)),
      filed('Low/Organ Hissing E4.wav', mono(hissing)),
      filed('High/Whine.wav', mono(tone(2, 13_000, [[1, 0.5]]))),
    ]
    const host = hostWith({ library: libraryOf({ '/home/me/Sounds': own }) })
    const { text } = await trialOf({ sounds: own.map(idOf), as: 'effect' }, host)
    const said = own.map((_, index) =>
      / By itself (.*)$/.exec(lineOf(text, index + 1))?.[1].replace(/[\d.]+ dB/g, '? dB'),
    )
    const even = 'an even mix that is as loud'
    expect(said).toEqual([
      `it has little over 4 kHz beside ${even} (? dB less).`,
      `it has far more air (? dB) than ${even}.`,
      `it has far more low mids (? dB) than ${even}, and little over 4 kHz (? dB less).`,
      `it has far more low mids (? dB) than ${even}.`,
      // What lies over 10 kHz is all there is of it.
      `it has far more air (? dB) than ${even}, and little between 4 and 10 kHz (? dB less).`,
    ])
  })
})

describe('sounds that are very unlike', () => {
  it('are still equally loud, and it is said that the file is soft and why', async () => {
    const { audio, sounds, text } = await trialOf({
      sounds: ['Click Dry', 'aurora'],
      as: 'effect',
    })
    const loud = sounds.map(({ from, to }) => metered(between(audio, from, to)).loudness)
    expect(Math.abs(loud[0] - loud[1])).toBeLessThan(0.5)
    expect(loud[1]).toBeLessThan(-26)
    expect(metered(audio).peak).toBeLessThanOrEqual(-1)
    expect(text).toMatch(/soft.*number 1/s)
    expect(text).toContain('turn it up')
    // It is the one that stands furthest over how loud it is, wherever that comes.
    const other = await trialOf({ sounds: ['aurora', 'Click Dry'], as: 'effect' })
    expect(other.text).toMatch(/That is soft.*: the peaks of number 2 stand/)
  })

  it('are asked to be turned up only where they are soft, which most trials are not', async () => {
    const { text } = await trialOf({ sounds: ['aurora'], as: 'pad' })
    expect(text).toMatch(/ It is at -\d+(\.\d)? LUFS, and has no peak held down\.$/m)
  })

  it('are soft from ten under what a piece is finished at', async () => {
    const said = async (sound: string, as: Role): Promise<string> =>
      (await trialOf({ sounds: [sound], as })).text
    const hats = await said('club-wide-tops', 'hats')
    expect(hats).toMatch(/ at -24\.\d LUFS, .*\. That is soft, so ask the person /)
    const snare = await said('club-short-dry', 'snare')
    expect(snare).toMatch(/ at -23\.\d LUFS, /)
    expect(snare).not.toContain('That is soft')
  })

  it('are as loud as the others allow where one of them makes no sound', async () => {
    const { audio, sounds, text } = await trialOf({
      sounds: ['Loops/Break 90bpm loop', 'Snare Muted'],
      as: 'snare',
    })
    const [first] = sounds
    expect(metered(between(audio, first.from, first.to)).peak).toBeGreaterThan(-1.2)
    expect(text).not.toMatch(/Infinity|NaN|null|undefined/)
  })
})

// --- Loops ----------------------------------------------------------------------------------------

describe('loops in one trial', () => {
  const BEATS = { slow: 60 / 90, fast: 60 / 140 }

  it('play as they are, each at its own tempo, with nothing under them, to the end of a bar', async () => {
    const { audio, sounds, text } = await trialOf({ sounds: [idOf(SLOW), idOf(FAST)] })
    for (const [{ from, to }, beat, file] of [
      [sounds[0], BEATS.slow, SLOW],
      [sounds[1], BEATS.fast, FAST],
    ] as const) {
      // Its last stroke has died away before its last bar is over, and nothing is heard after that.
      const bars = Math.round((to - from) / (4 * beat))
      expect(bars).toBe(4)
      expect(highestOf(between(audio, from + bars * 4 * beat + 0.03, to + 0.4))).toBe(0)
      const its = file.audio?.channels[0] ?? new Float32Array()
      const [heard] = between(audio, from, to).channels
      // At its own tempo a sound is its own samples, at another rate and level: the hits stand where they stood.
      const strongestAt = (samples: Float32Array, rate: number, at: number): number => {
        const [start, end] = [at - 0.02, at + 0.05].map((sec) =>
          Math.max(0, Math.round(sec * rate)),
        )
        return samples.subarray(start, end).reduce((sum, x) => sum + x * x, 0)
      }
      for (let hit = 0; hit < 4 * bars; hit += 1) {
        const on = strongestAt(heard, audio.sampleRate, hit * beat)
        const off = strongestAt(heard, audio.sampleRate, (hit + 0.5) * beat)
        expect(on).toBeGreaterThan(20 * off)
        expect(strongestAt(its, RATE, (hit % 8) * beat)).toBeGreaterThan(0)
      }
    }
    expect(text).not.toContain('BPM is')
    expect(alongIn(text)).toEqual([])
    expect(text).not.toContain('who else is heard')
  })

  /** So many beats at 120 BPM, whose file says how many of them a bar has. */
  function counted(beats: number, meter: readonly [number, number]): Filed {
    const ticks = Array.from({ length: beats }, (_, at) => [at / 2, tick(0.2, 0.6, 7)] as const)
    const { found, audio } = filed('Loops/Counted 120bpm loop.wav', mono(laid(beats / 2, ticks)))
    const facts = { tempo: 120, beats, meter }
    return { audio, found: { ...found, header: { ...found.header, facts } } }
  }
  const PLACE = '/home/me/Loops/Counted 120bpm loop.wav'
  async function lasts(sound: string, over: Partial<ToolHost>): Promise<number> {
    const [{ from, to }] = (await trialOf({ sounds: [sound] }, hostWith(over))).sounds
    return to - from
  }
  /** Twelve beats of a file that says four to a bar. They are four bars of three where nothing says so. */
  const TWELVE = counted(12, [4, 4])
  const [AS_IT_SAYS, AS_IS_LIKELY] = [4 * 2, 4 * 1.5]

  it('are over at the end of a bar that is as long as their file says', async () => {
    const library = libraryOf({ '/home/me': [TWELVE] })
    const files = withFiles(new Map([[PLACE, TWELVE]]))
    expect(await lasts(idOf(TWELVE), { library })).toBeCloseTo(AS_IS_LIKELY, 0)
    // Its file is asked where it lies in a library, and where it lies in none.
    expect(await lasts(idOf(TWELVE), { library, ...files })).toBeCloseTo(AS_IT_SAYS, 0)
    expect(await lasts(PLACE, { library: undefined, ...files })).toBeCloseTo(AS_IT_SAYS, 0)
  })

  it('are heard where their file cannot be read again, which would say how long a bar is', async () => {
    const library = libraryOf({ '/home/me': [TWELVE] })
    const heard = await lasts(idOf(TWELVE), { library, ...withFiles(new Map()) })
    expect(heard).toBeCloseTo(AS_IS_LIKELY, 0)
  })

  it('are asked for their bars where they are, and not where they were before', async () => {
    const place = { ...TWELVE.found.place, path: 'Old/Counted 120bpm loop.wav', away: true }
    const left = { ...TWELVE, found: { ...TWELVE.found, place } }
    const shelf = libraryOf({ '/home/me': [TWELVE, left] })
    // No library has to say first where something is now.
    const library: ToolLibrary = {
      ...shelf,
      get(id) {
        const entry = shelf.get(id)
        return entry && { ...entry, places: [...entry.places].reverse() }
      },
    }
    expect(library.get(idOf(TWELVE))?.places.map(({ away = false }) => away)).toEqual([true, false])
    const files = withFiles(new Map([[PLACE, TWELVE]]))
    expect(await lasts(idOf(TWELVE), { library, ...files })).toBeCloseTo(AS_IT_SAYS, 0)
  })

  it('have three beats to a bar where their file counts six eighths', async () => {
    const its = counted(24, [6, 8])
    const library = libraryOf({ '/home/me': [its] })
    const files = withFiles(new Map([[PLACE, its]]))
    const { text } = await trialOf({ sounds: [idOf(its)] }, hostWith({ library, ...files }))
    expect(lineOf(text, 1)).toContain('Only the first 4 of its 8 bars are heard.')
  })

  it('are fitted to a tempo that is given, and each says what that did to it', async () => {
    const { audio, sounds, text } = await trialOf({ sounds: [idOf(SLOW), idOf(FAST)], tempo: 120 })
    const [first, second] = sounds.map(({ from, to }) => to - from)
    expect(first).toBeCloseTo(second, 1)
    expect(lineOf(text, 1)).toContain('at 90 BPM')
    expect(lineOf(text, 1)).toContain('120')
    expect(lineOf(text, 2)).toContain('at 140 BPM')
    // Its name is said once, and what was given is of use.
    expect(text).not.toMatch(/is a loop|changed nothing/)
    expect(alongIn(text)).toEqual([
      'From the middle of each place the bass and the piano play along, the same each time.',
    ])
    // In the second half others play under it, so it is never as silent between the hits as it is alone.
    for (const { from, to } of sounds) {
      const middle = (from + to) / 2
      const quietest = (start: number, end: number): number => {
        let least = Infinity
        for (let at = start; at + 0.05 <= end; at += 0.05) {
          least = Math.min(least, highestOf(between(audio, at, at + 0.05)))
        }
        return least
      }
      expect(quietest(middle + 0.2, to - 1.5)).toBeGreaterThan(4 * quietest(from, middle - 0.6))
    }
  })

  it('are fitted to one key, however that is written', async () => {
    const host = hostWith()
    const args = { sounds: [idOf(SLOW)], tempo: 120 }
    const { name } = await trialOf({ ...args, key: 'a minor' }, host)
    expect(readTrial(await workNamed(name, host))).toMatchObject({ tempo: 120, key: 'A minor' })
    const { text } = await call({ ...args, key: 'A minor' }, host)
    expect(text).toContain(`the same as ${name}`)
  })

  it('are heard up to their last beat where they go on after it, and that is said', async () => {
    // Its file says how many beats it holds, and is longer by less than one of them.
    const { found, audio } = beatAt(120, 'Room', 0.3)
    const facts = { tempo: 120, beats: 8 }
    const its = { audio, found: { ...found, header: { ...found.header, facts } } }
    const host = hostWith({ library: libraryOf({ '/loops': [its] }) })
    const fits: readonly JsonObject[] = [{}, { tempo: 100 }]
    for (const fit of fits) {
      const { text, sounds } = await trialOf({ sounds: ['Room 120bpm loop'], ...fit }, host)
      expect(sounds[0].to - sounds[0].from).toBeGreaterThan(7.5)
      expect(lineOf(text, 1)).toContain('What rings on after its last beat is left out.')
      // How that is written in a piece is nothing to tell a person.
      expect(text).not.toMatch(/goes past|goes round/)
    }
  })

  it('are as loud as they can be where nothing is heard in one of them, which is said of that', async () => {
    const empty = filed('Loops/Empty 120bpm loop.wav', mono(new Float32Array(4 * RATE)))
    const host = hostWith({ library: libraryOf({ '/loops': [SLOW, FAST, empty] }) })
    const said = `${idOf(empty)} "Empty 120bpm loop", from 0:00. It plays and makes no sound that can be heard.`
    const { audio, sounds, text } = await trialOf(
      { sounds: [empty, SLOW, FAST].map(idOf), as: 'drums' },
      host,
    )
    expect(text).toMatch(/All that can be heard are equally loud, at -[\d.]+ LUFS/)
    expect(lineOf(text, 1)).toBe(`1. ${said}`)
    expect(highestOf(between(audio, sounds[0].from, sounds[0].to))).toBe(0)
    expect(metered(audio).peak).toBeGreaterThan(-1.2)
    const alone = await trialOf({ sounds: [idOf(empty)], as: 'drums' }, host)
    expect(alone.text).toContain(`\n\nOne tick comes before it.\n1. ${said}\n`)
  })

  it('are fitted beside a sound that is none as well', async () => {
    const args = { sounds: ['Hat Thin', idOf(FAST)], as: 'hats' }
    const { text } = await trialOf({ ...args, tempo: 120 })
    expect(text).not.toContain('changed nothing')
    expect(lineOf(text, 2)).toMatch(/at 140 BPM.*to play at 120/)
    // The hat has them at the pace of its own passage, and a loop as it is has nobody.
    expect(alongIn(text)).toEqual([
      'From the middle of each place the bass and the piano play along.',
    ])
    expect(alongIn((await trialOf(args)).text)).toEqual([
      'From the middle of number 1 the bass and the piano play along.',
    ])
  })

  it('are the only ones that a tempo and a key say anything of', async () => {
    const host = hostWith()
    const { name, text } = await trialOf({ sounds: ['Hat Thin'], tempo: 120, key: 'A minor' }, host)
    expect(text).toContain('"tempo" and "key" changed nothing')
    // So it is the same trial without them.
    expect((await call({ sounds: ['Hat Thin'] }, host)).text).toContain(`the same as ${name}`)
  })
})

// --- What can be sent -------------------------------------------------------------------------------

describe('what a search answers with', () => {
  const works = hostWith().works
  const host = hostWith({ works })

  /** What each hit of a search begins with, as it stands in the text, beside what the data has of it. */
  async function hitsOf(args: JsonObject) {
    const { text, data } = await callTool(findSoundsTool, args, host)
    const {
      library,
      builtIn,
      made = [],
    } = data as unknown as {
      library: { id: string }[]
      builtIn: { id: string; preset?: string; kind: string }[]
      made?: { id: string }[]
    }
    const written = text
      .split('\n')
      .flatMap((line) => /^- (\S+(?: with the preset "[^"]*"| "[^"]*")?): /.exec(line)?.[1] ?? [])
    return { written, hits: [...library, ...made, ...builtIn] }
  }

  it.each([
    ['a sound of the library', { text: 'rain', from: 'library', limit: 1 }],
    ['an instrument of the library', { text: 'cello', kind: 'instrument', from: 'library' }],
    [
      'an instrument of the package',
      { text: 'felt piano', kind: 'instrument', from: 'built-in', limit: 3 },
    ],
    [
      'a preset of the bank',
      { text: 'acid dub weight', kind: 'instrument', from: 'built-in', limit: 2 },
    ],
    ['a sound effect', { text: 'door slam', kind: 'recipe', limit: 2 }],
  ])('can be sent as it stands: %s', async (_, args) => {
    const { written, hits } = await hitsOf(args)
    expect(written.length).toBeGreaterThan(0)
    expect(written).toHaveLength(hits.length)
    const { sounds, text } = await trialOf({ sounds: written, as: 'effect' }, host)
    // A list has an instrument and the preset it comes with. The two are one sound, which is heard once.
    const isLeftOut = (hit: string): boolean => text.includes(`${hit} was left out`)
    const its = hits.filter((_, index) => !isLeftOut(written[index]))
    expect(its.length).toBeGreaterThanOrEqual(Math.max(1, hits.length - 1))
    const heardWith = (hit: { id: string; preset?: string }) => hit.preset ?? asItComes(hit.id)
    expect(sounds.map(({ id, preset }) => ({ id, preset }))).toEqual(
      its.map((hit) => ({ id: hit.id, preset: heardWith(hit) })),
    )
  })

  it('can be sent as it stands: something that was made here', async () => {
    const drip = workOf('Slow drip', 1, 'sound')
    await works.keep(drip, [mono(tick(0.3))])
    const { written, hits } = await hitsOf({ text: 'slow drip', kind: 'one-shot', limit: 1 })
    expect(hits[0]).toMatchObject({ id: 'slow-drip@1' })
    const { sounds } = await trialOf({ sounds: [written[0]], as: 'effect' }, host)
    expect(sounds).toMatchObject([{ id: 'slow-drip@1', name: 'Slow drip' }])
  })

  it('is refused where it is an effect, with where that is heard', async () => {
    const { written } = await hitsOf({ text: 'plate reverb', kind: 'effect', limit: 3 })
    expect(written).toHaveLength(3)
    const { text, failed } = await call({ sounds: written }, host)
    expect(failed).toBe(true)
    for (const each of written) expect(text).toContain(each.split(' ')[0])
    expect(text).toContain('has no sound of its own')
    expect(text).toContain('"effects"')
  })
})

describe('a sound of the package', () => {
  it.each([
    ['felt-piano', 'Felt'],
    ['Felt piano', 'Felt'],
    ['felt-piano with the preset "Bare"', 'Bare'],
    ['felt-piano: Bare', 'Bare'],
    ['Felt piano: bare', 'Bare'],
  ])('is named as %s', async (asked, preset) => {
    const { sounds } = await trialOf({ sounds: [asked], as: 'effect' })
    expect(sounds).toMatchObject([{ id: 'felt-piano', preset, name: `Felt Piano: ${preset}` }])
  })

  it('is told and kept with the preset that it is as it comes, where it is one', async () => {
    const host = hostWith()
    const { name, sounds, text } = await trialOf({ sounds: ['organ', 'zither'], as: 'pad' }, host)
    const [organ, zither] = [1, 2].map((number) => lineOf(text, number))
    expect(organ).toMatch(/^1\. organ with the preset "Harmonium", from \d:\d\d\./)
    // This one begins from settings that none of its presets has.
    expect(zither).toMatch(/^2\. zither, from \d:\d\d\./)
    const kept = [
      { number: 1, id: 'organ', preset: 'Harmonium', name: 'Reed Organ: Harmonium' },
      { number: 2, id: 'zither', name: 'Zither' },
    ]
    expect(sounds.map(({ from: _from, to: _to, ...its }) => its)).toEqual(kept)
    expect(readTrial(await workNamed(name, host))?.sounds).toEqual(kept)
    // Whoever asks for that preset asks for the same sound.
    const again = await trialOf({ sounds: ['organ: Harmonium', 'zither'], as: 'pad' }, host)
    expect(again.text).toContain(`the same as ${name}, so nothing was made`)
  })

  it('is refused by a preset it has not, with those that are near', async () => {
    const { text, failed } = await call({ sounds: ['felt-piano: Intimat'] }, hostWith())
    expect(failed).toBe(true)
    expect(text).toContain('felt-piano has no preset "Intimat"')
    expect(text).toContain('Nearest: Intimate')
  })

  it('is heard once where it is named as it comes and with the preset it comes with', async () => {
    const [plain, felt] = await Promise.all(
      ['felt-piano', 'felt-piano: Felt'].map((asked) => trialOf({ sounds: [asked], as: 'effect' })),
    )
    // Nobody could choose between the two.
    expect(apartFrom(plain.audio, felt.audio)).toBe(-Infinity)
    for (const [asked, left] of [
      [['felt-piano', 'felt-piano: Hall', 'felt-piano: Felt'], 'felt-piano with the preset "Felt"'],
      [['felt-piano: Felt', 'felt-piano: Hall', 'felt-piano'], 'felt-piano'],
    ] as const) {
      const { sounds, text } = await trialOf({ sounds: [...asked], as: 'effect' })
      expect(sounds.map(({ number, preset }) => [number, preset])).toEqual([
        [1, 'Felt'],
        [2, 'Hall'],
      ])
      expect(text).toContain(`\n${left} was left out, since number 1 is the same sound`)
    }
  })

  it('is a preset of the bank that is written as one of the instrument that plays it', async () => {
    const [bank] = FACTORY_PRESETS.filter(({ id }) => id === 'acid-dub-weight')
    const asked = `${bank.instrument.deviceId}: ${bank.name}`
    const { sounds } = await trialOf({ sounds: [asked], as: 'effect' })
    expect(sounds).toMatchObject([{ id: 'acid-dub-weight', name: bank.name }])
    expect(sounds[0].preset).toBeUndefined()
  })

  it('is a sound effect by its title, until a person has one that is called so', async () => {
    const own = filed('Field/Owl.wav', mono(noise(1, 0.2, 9)))
    const library = libraryOf({ '/field': [own] }, [])
    const args = { sounds: ['Owl'], as: 'effect' }
    const { sounds, text } = await trialOf(args, hostWith({ library }))
    expect(sounds).toMatchObject([{ id: 'owl', name: 'Owl' }])
    expect(text).not.toContain('is the name of no sound')
    // What lies in a library is looked at anew for each call.
    const refresh = async (): Promise<void> => void (await library.add('/field'))
    const its = await trialOf(args, hostWith({ library: { ...library, refresh } }))
    expect(its.sounds).toMatchObject([{ id: idOf(own), name: 'Owl' }])
  })

  it('is what a part in the role that they are heard in would play', async () => {
    const played = async (over: JsonObject): Promise<string> =>
      (await trialOf({ sounds: ['crash'], ...over })).sounds[0].id
    expect(await played({ as: 'texture' })).toBe('car-crash')
    expect(await played({})).toBe('crash-cymbal')
  })

  it('is one of a pack by its id, where the library has something that its words are near to', async () => {
    const packed = (await loadFactoryPacks()).find(
      ({ category, name }) => category === 'pad' && /\bpad\b/i.test(name),
    )
    if (!packed) throw new Error('no pack has a pad')
    // It dies away. What goes on evenly is taken for a loop, and is not what words alone lead to.
    const note = mono(shaped(tone(3, hertz(48), harmonics(1, 5)), dying(2)))
    const own = filed(`Pads/${packed.id.replaceAll('-', ' ')} two.wav`, note)
    const host = hostWith({ library: libraryOf({ '/home/me/Sounds': [own] }) })
    const { sounds, text } = await trialOf({ sounds: [packed.id], as: 'effect' }, host)
    expect(sounds).toMatchObject([{ id: packed.id, name: packed.name }])
    expect(text).not.toContain('is the name of no sound')
  })
})

describe('an instrument of the package that has few notes', () => {
  it.each([
    ['acid-bass: Held sub tone', 'chords', 'C1 to F#3'],
    // This one is in a pack, and is measured for it.
    ['walk-up-amens-elder-walks-from-below', 'bell', 'C1 to F#5'],
  ])('plays those that were measured of it: %s', async (sound, as, has) => {
    const { text } = await trialOf({ sounds: [sound], as })
    expect(lineOf(text, 1)).toContain(
      `It has ${has}, so notes of the passage are moved by whole octaves.`,
    )
  })
})

describe('what cannot be tried', () => {
  const host = hostWith()
  const refusedWith = async (args: JsonObject): Promise<string> => {
    const { text, failed } = await call(args, host)
    expect(failed).toBe(true)
    expect(await keptIn(host)).toEqual([])
    return text
  }

  it('is none, or more than six', async () => {
    expect(await refusedWith({ sounds: [] })).toContain('"sounds": expected at least 1 items')
    const seven = ['harp', 'flute', 'organ', 'choir', 'horns', 'ice', 'dusk']
    expect(await refusedWith({ sounds: seven })).toContain('"sounds": expected at most 6 items')
    expect(await refusedWith({})).toContain('"sounds" is required')
  })

  it.each([
    [['felt-piano', 'felt-piano']],
    [['felt-piano', 'Felt Piano']],
    [['Hat Thin', idOf(HAT)]],
    [['felt-piano: Bare', 'felt-piano with the preset "Bare"']],
    // Neither is the name of a sound, and one is nearest to both.
    [['rain on a tin roof', 'rain on an old tin roof']],
  ])('is one sound twice: %j', async (sounds) => {
    const text = await refusedWith({ sounds })
    expect(text).toContain(`${JSON.stringify(sounds[0])} and ${JSON.stringify(sounds[1])}`)
    expect(text).toMatch(/are the same sound, \S.*\. Name it once\./)
  })

  it('is one recording by two of its places, or one that was made here by two of its names', async () => {
    const [here, there] = ['/a/Tap.wav', '/b/Tap.wav']
    const tap = filed('Tap.wav', mono(tick(0.2)))
    const two = hostWith(withFiles(new Map([here, there].map((place) => [place, tap] as const))))
    const { text } = await call({ sounds: [here, there] }, two)
    expect(text).toContain(`"${here}" and "${there}" are the same sound, ${here}. Name it once.`)
    expect(await keptIn(two)).toEqual([])

    const made = hostWith()
    await made.works.keep(workOf('Tap', 1, 'sound'), [mono(tick(0.2))])
    const its = await call({ sounds: ['tap@1', 'tap@1-1'] }, made)
    expect(its.text).toContain('"tap@1" and "tap@1-1" are the same sound, tap@1. Name it once.')
  })

  it('is told by where it stands in the call where two names of it are cut to the same text', async () => {
    const folder = '/home/me/A folder with a name that is longer than what is told of it'
    const both = ['One', 'Two'].map((name) => `${folder}/${name}.wav`)
    const files = withFiles(new Map(both.map((place) => [place, HAT] as const)))
    const { text } = await call({ sounds: ['Snare Crisp', ...both] }, hostWith(files))
    expect(text).toContain('- 2 and 3 in "sounds" are the same sound, ')
  })

  it('is no name at all', async () => {
    const text = await refusedWith({ sounds: ['', ' ', 'Hat Thin'] })
    expect(text).toContain('one thing is wrong')
    expect(text).toContain('No name was given')
  })

  it('is never one of two presets of one instrument', async () => {
    const { sounds } = await trialOf({
      sounds: ['felt-piano: Bare', 'felt-piano: Hall', 'felt-piano'],
      as: 'effect',
    })
    expect(sounds.map(({ preset }) => preset)).toEqual(['Bare', 'Hall', 'Felt'])
  })

  it('is a name that leads nowhere, told with what is near and with all else that is wrong', async () => {
    const text = await refusedWith({
      sounds: ['zzqx vrumpf', 'hall', 'lib:aaaaaaaaaaaa', 'Hat Thin', 'fdn-reverb'],
    })
    expect(text).toContain('4 things are wrong')
    expect(text).toMatch(/"zzqx vrumpf" here\. find_sounds finds one by words\./)
    expect(text).toMatch(/"hall" here\. Nearest: \S+-hall, /)
    expect(text).toContain(
      'nothing with the id lib:aaaaaaaaaaaa. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again.',
    )
    expect(text).toContain('fdn-reverb')
    expect(text).not.toContain('Hat Thin')
  })

  it('is a sound that is not where it was', async () => {
    const library = libraryOf({ '/music': [listed('Gone/Kick 09.wav', { number: 3 })] })
    const { text, failed } = await call({ sounds: ['Kick 09'] }, hostWith({ library }))
    expect(failed).toBe(true)
    expect(text).toContain('"Kick 09" is not where it was')
  })

  it('is nothing that comes with the package only because the library cannot be opened', async () => {
    const refresh = (): Promise<void> =>
      Promise.reject(new Error('its list was written by another'))
    const closed = hostWith({ library: { ...LIBRARY, refresh } })
    const { sounds } = await trialOf({ sounds: ['footstep-gravel'] }, closed)
    expect(sounds).toMatchObject([{ id: 'footstep-gravel' }])
  })

  it('is a place where no file is, though an instrument is called so', async () => {
    const nothing = hostWith(withFiles(new Map()))
    const { text, failed } = await call({ sounds: ['./tine-piano'] }, nothing)
    expect(failed).toBe(true)
    expect(text).toContain('There is no "./tine-piano".')
  })

  it('is a kit that is asked for a tune, and a key that is none', async () => {
    expect(await refusedWith({ sounds: ['drum-kit', 'harp'], as: 'lead' })).toContain(
      'which has drums and no notes. Hear it as "drums".',
    )
    expect(await refusedWith({ sounds: ['harp'], key: 'H minor' })).toContain('"H minor" is no key')
  })

  it('is told what a call takes where "as" goes by another name', async () => {
    const text = await refusedWith({ sounds: ['Hat Thin'], role: 'hats' })
    expect(text).toContain('- "role" is not a known property. Was "as" meant?')
    expect(await refusedWith({ sounds: ['Hat Thin'], role: 'top' })).toContain(
      '- "role" is not a known property. It takes sounds, as, tempo, key, title',
    )
  })

  it('is told where a name was only like one, and the nearest is taken', async () => {
    const { sounds, text } = await trialOf({ sounds: ['rain on a tin roof'], as: 'effect' })
    expect(sounds).toHaveLength(1)
    expect(lineOf(text, 1)).toContain('"rain on a tin roof" is the name of no sound')
  })
})

// --- The same again --------------------------------------------------------------------------------

describe('a trial that is asked for again', () => {
  /** Lets everything that waits on nothing be done, as many times. */
  const turns = async (times: number): Promise<void> => {
    for (let turn = 0; turn < times; turn += 1) await new Promise((resolve) => setTimeout(resolve))
  }

  /** The same host, where each work that is found is as this says. */
  function finding(host: ToolHost, said: (work: KeptWork) => KeptWork): ToolHost {
    const { works } = host
    const open: typeof works.open = async (asked) => {
      const found = await works.open(asked)
      return 'work' in found ? { work: said(found.work) } : found
    }
    const newestThat: typeof works.newestThat = async (its, isIt) => {
      const found = await works.newestThat(its, (work) => isIt(said(work)))
      return found && said(found)
    }
    return { ...host, works: { ...works, open, newestThat } }
  }

  /** The same, where the document of one work says something else. */
  const saying = (
    name: string,
    host: ToolHost,
    other: (document: JsonObject) => JsonObject,
  ): ToolHost =>
    finding(host, (work) =>
      work.name === name ? { ...work, document: other(work.document) } : work,
    )

  it('is told again with nothing made, and all that was said of its sounds', async () => {
    const { workers, jobs } = counting()
    const host = hostWith({ workers })
    const first = await trialOf({ sounds: ['Snare Muted', 'Hat Thin'] }, host)
    const before = jobs.length
    const again = await trialOf({ sounds: [idOf(NOTHING), idOf(HAT)], as: 'snare' }, host)
    expect(jobs.slice(before).filter((job) => !job.startsWith('hear'))).toEqual([])
    expect(again.text).toContain('the same as trial-of-snares@1, so nothing was made')
    expect(again.sounds).toEqual(first.sounds)
    for (const number of [1, 2]) expect(lineOf(again.text, number)).toBe(lineOf(first.text, number))
    expect(alongIn(again.text)).toHaveLength(1)
    expect(alongIn(again.text)).toEqual(alongIn(first.text))
    expect(await keptIn(host)).toEqual(['trial-of-snares@1'])
  })

  it('is one work for two that ask at once, and each is told of it', async () => {
    const host = hostWith()
    const args = { sounds: ['Snare Crisp', 'Hat Thin'] }
    const [one, two] = await Promise.all([trialOf(args, host), trialOf(args, host)])
    expect(one.text).toBe(two.text)
    expect(await keptIn(host)).toEqual(['trial-of-snares@1'])
  })

  it('is not one of other sounds that is made under its title at the same moment', async () => {
    const host = hostWith()
    const both = ['Snare Crisp', 'Hat Thin']
    const made = await Promise.all(
      both.map((each) => trialOf({ sounds: [each], as: 'snare' }, host)),
    )
    expect(made.map(({ sounds }) => sounds.map(({ name }) => name))).toEqual([[both[0]], [both[1]]])
    expect(await keptIn(host)).toEqual(['trial-of-snares@1,2'])
  })

  it('is the version before one that was asked for after it, whichever is done first', async () => {
    let [isHeld, isLetGo, going] = [false, false, 0]
    let letGo = (): void => undefined
    const held = new Promise<void>((resolve) => (letGo = resolve))
    // The first one is held where it comes to be measured, until the second has nothing left to do.
    const run: Workers['run'] = (name, input, its) => {
      isHeld ||= name === 'measure'
      const before = isHeld && !isLetGo ? held : Promise.resolve()
      going += 1
      const done = before.then((): Promise<unknown> => inline.run(name, input, its))
      void done.finally(() => (going -= 1)).catch(() => undefined)
      return done as ReturnType<Jobs[typeof name]>
    }
    const host = hostWith({ workers: { width: 1, run } })
    const first = trialOf({ sounds: ['Snare Crisp', 'Hat Thin'], as: 'snare' }, host)
    await vi.waitFor(() => expect(isHeld).toBe(true), { timeout: 20_000 })
    await turns(1)
    const [waiting, second] = [going, trialOf({ sounds: ['Snare Muted'], as: 'snare' }, host)]
    isLetGo = true
    for (let quiet = 0; quiet < 5; quiet += 1) {
      await turns(10)
      if (going > waiting) quiet = 0
    }
    letGo()
    const made = await Promise.all([first, second])
    expect(made.map(({ name }) => name)).toEqual(['trial-of-snares@1', 'trial-of-snares@2'])
  })

  it('is waited for by the same call, where it takes longer than a call waits', async () => {
    let letGo = (): void => undefined
    const held = new Promise<void>((resolve) => {
      letGo = resolve
    })
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        const done = held.then((): Promise<unknown> => inline.run(name, input, run))
        return done as ReturnType<Jobs[typeof name]>
      },
    }
    const making = new Making(0)
    const host = hostWith({ workers, making })
    const args = { sounds: ['Snare Crisp', 'Hat Thin'], title: 'Two of them' }
    // Nothing of it is made as long as this holds it, so no call has all of it.
    for (let asked = 0; asked < 2; asked += 1) {
      const { text, failed } = await call(args, host)
      expect(failed).toBeUndefined()
      expect(text).toMatch(/^two-of-them is being made: 0% is done/)
      expect(text).toContain('same call again')
      expect(text).not.toContain('"from"')
    }
    letGo()
    const [name] = making.names()
    const isOver = async () => expect(await making.madeAs(name)).toBeDefined()
    // This ends before the test does, so one that is never over is told as that.
    await vi.waitFor(isOver, { timeout: 50_000 })
    expect((await call(args, host)).text).toContain('two-of-them@1 is made')
    expect(await keptIn(host)).toEqual(['two-of-them@1'])
  })

  it('leaves nothing where the call was ended in the middle, and is made by the next one', async () => {
    const host = hostWith()
    const args = { sounds: ['Snare Crisp', 'Hat Thin'] }
    const ending = new AbortController()
    const told: number[] = []
    const ended = call(args, host, {
      signal: ending.signal,
      onProgress: (done) => {
        told.push(done)
        if (told.length === 2) ending.abort(new Error('the person has gone'))
      },
    })
    await expect(ended).rejects.toThrow('the person has gone')
    expect(await keptIn(host)).toEqual([])
    expect((await trialOf(args, host)).name).toBe('trial-of-snares@1')
  })

  it('leaves nothing where the call was ended as the last of it was measured', async () => {
    const args = { sounds: ['Hat Thin'], as: 'hats' }
    const { workers: counted, jobs } = counting()
    await trialOf(args, hostWith({ workers: counted }))
    const ending = new AbortController()
    let left = jobs.length
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        const making = inline.run(name, input, run)
        void Promise.resolve(making).then(() => {
          left -= 1
          if (left === 0) ending.abort(new Error('the person has gone'))
        })
        return making
      },
    }
    const host = hostWith({ workers })
    await expect(call(args, host, { signal: ending.signal })).rejects.toThrow('the person has gone')
    expect(left).toBe(0)
    expect((await trialOf(args, host)).text).toContain('trial-of-hats@1 is made')
  })

  it('says how far it is, always rising', async () => {
    const told: number[] = []
    const host = hostWith()
    const said: string[] = []
    await call({ sounds: ['Snare Crisp', 'Hat Thin'] }, host, {
      onProgress: (done, words) => {
        told.push(done)
        said.push(words)
      },
    })
    expect(told.length).toBeGreaterThan(3)
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(Math.min(...told)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...told)).toBeLessThanOrEqual(1)
    expect(said.at(-1)).toContain('2 of 2')
  })

  it('is the next version where it has other sounds, and has the title that is given', async () => {
    const host = hostWith()
    expect((await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, host)).name).toBe('trial-of-hats@1')
    expect((await trialOf({ sounds: ['Snare Crisp'], as: 'hats' }, host)).name).toBe(
      'trial-of-hats@2',
    )
    const titled = await trialOf({ sounds: ['Hat Thin'], as: 'hats', title: 'Which hat?' }, host)
    expect(titled.name).toBe('which-hat@1')
  })

  it('is told again as well where others were made under its title since then', async () => {
    const { workers, jobs } = counting()
    const host = hostWith({ workers })
    await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, host)
    await trialOf({ sounds: ['Snare Crisp'], as: 'hats' }, host)
    const before = jobs.filter((job) => job.startsWith('stretch')).length
    // A title of nothing but spaces is none.
    const { text, name } = await trialOf({ sounds: ['Hat Thin'], as: 'hats', title: '  ' }, host)
    expect(name).toBe('trial-of-hats@1')
    expect(text).toContain('the same as trial-of-hats@1, so nothing was made')
    expect(jobs.filter((job) => job.startsWith('stretch'))).toHaveLength(before)
    expect(await keptIn(host)).toEqual(['trial-of-hats@1,2'])
  })

  it.each<[string, (document: JsonObject) => JsonObject]>([
    ['lost what came of it', ({ heard: _, ...document }) => document],
    [
      'says it of fewer sounds',
      (document) => ({ ...document, heard: { loudness: -20, sounds: [] } }),
    ],
    [
      'says it in a way that cannot be read',
      (document) => ({
        ...document,
        heard: { loudness: -20, sounds: [{ number: 1, from: 'soon', to: 3, said: 'dull' }] },
      }),
    ],
  ])('is made again where its document was changed by hand and %s', async (_, changed) => {
    const host = hostWith()
    const { name } = await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, host)
    const byHand = saying(name, host, changed)
    const again = await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, byHand)
    expect(again.name).toBe('trial-of-hats@2')
    expect(again.text).toContain('trial-of-hats@2 is made')
  })

  it('is told again where it was kept with no word of the preset that an instrument comes with', async () => {
    const host = hostWith()
    const args = { sounds: ['organ', 'felt-piano: Bare', 'Hat Thin'], as: 'pad' }
    const first = await trialOf(args, host)
    const [organ, ...others] = first.sounds.map(({ from: _from, to: _to, ...its }) => ({ ...its }))
    const { preset, ...its } = organ
    expect(preset).toBe('Harmonium')
    const before = saying(first.name, host, (document) => ({
      ...document,
      sounds: [{ ...its, name: 'Reed Organ' }, ...others],
    }))
    const again = await trialOf(args, before)
    expect(again.text).toContain(`the same as ${first.name}, so nothing was made`)
    expect(again.sounds).toEqual(first.sounds)
    for (const number of [1, 2, 3])
      expect(lineOf(again.text, number)).toBe(lineOf(first.text, number))
  })

  it('is made again where a person deleted its file', async () => {
    const host = hostWith()
    await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, host)
    const files = { audio: [], document: '/made/trial-of-hats@1.json' }
    const without = finding(host, (work) => ({ ...work, files }))
    expect((await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, without)).name).toBe(
      'trial-of-hats@2',
    )
  })
})

describe('a file that lies in no library', () => {
  const PLACE = '/home/me/Desktop/Hat Loose.wav'
  /** Other ways to the same sound: from where the program was begun, and by its name alone. */
  const [HERE, NAME] = ['./Hat Loose', 'Hat Loose.wav']
  const hiss = mono(tick(0.1, 0.5, 11))
  const LOOSE = filed('Desktop/Hat Loose.wav', hiss)
  const as = 'hats'

  /** A host on which it was heard, and rejected as number 1. Something else lies in its place since. */
  async function without() {
    const files = new Map([PLACE, HERE, NAME].map((each) => [each, LOOSE] as const))
    const host = hostWith({ library: undefined, ...withFiles(files) })
    const { name } = await trialOf({ sounds: [PLACE, 'drum-kit'], as }, host)
    files.set(PLACE, SNARE)
    const of = await workNamed(name, host)
    await say(host, { of, reject: ['1'], said: 'it hisses' })
    return { files, host, of }
  }

  /** What is told of a piece that has a part for each of these. */
  async function told(host: ToolHost, sounds: Readonly<Record<string, string>>): Promise<string> {
    const names = Object.keys(sounds)
    const parts = Object.fromEntries(names.map((name) => [name, { sound: sounds[name] }]))
    const play = Object.fromEntries(names.map((name) => [name, { steps: 'x.x.' }]))
    const piece = { title: 'One bar', tempo: 240, parts, sections: { A: { bars: 1, play } } }
    return (await callTool(makeMusic, { piece, check: true }, host)).text
  }

  it('is tried by its place, and anew where there is another sound in it since', async () => {
    const files = new Map([[PLACE, LOOSE]])
    const host = hostWith({ library: undefined, ...withFiles(files) })
    const args = { sounds: [PLACE], as }
    const first = await trialOf(args, host)
    expect(first.sounds).toEqual([expect.objectContaining({ id: PLACE, name: 'Hat Loose' })])
    expect((await trialOf(args, host)).text).toContain(`the same as ${first.name}, so nothing`)
    files.set(PLACE, SNARE)
    const { name, audio } = await trialOf(args, host)
    expect(name).toBe('trial-of-hats@2')
    expect(apartFrom(audio, first.audio)).toBeGreaterThan(-20)
  })

  it('is rejected as the sound that was heard, by whatever way it is named', async () => {
    const { host, of } = await without()
    const { text } = await trialOf({ sounds: [HERE, PLACE], as }, host)
    expect(rejectedIn(text)).toEqual([
      `number 1: ${idOf(LOOSE)} "Hat Loose" was rejected ("it hisses")`,
    ])
    await say(host, { of, allow: ['1'] })
    expect((await trialOf({ sounds: [HERE], as }, host)).text).not.toContain('was rejected')
  })

  it('is left out of a search once its folder is in the library', async () => {
    const { host } = await without()
    const library = libraryOf({
      '/home/me/Desktop': [
        filed('Hat Loose.wav', hiss),
        filed('Hat Tight.wav', mono(tick(0.05, 0.4, 3))),
      ],
    })
    const args = { text: 'hat', from: 'library' }
    const { text } = await callTool(findSoundsTool, args, { ...host, library })
    expect(text).toContain('"Hat Tight"')
    expect(text).not.toContain(`- ${idOf(LOOSE)}`)
    expect(text).toContain(
      `1 was left out, because it was rejected: ${idOf(LOOSE)} "Hat Loose" ("it hisses"). keep_verdict {"allow":["${idOf(LOOSE)}"]} offers it again.`,
    )
  })

  it('is played by a piece that names it, which is told of it', async () => {
    const { host } = await without()
    const text = await told(host, { hats: HERE, shaker: NAME, snare: PLACE })
    const its = (asked: string): string => `${idOf(LOOSE)} "${asked}" was rejected ("it hisses")`
    expect(rejectedIn(text)).toEqual([
      `parts.hats.sound: ${its(HERE)}`,
      `parts.shaker.sound: ${its(NAME)}`,
    ])
    // The call that lifts it is good as it stands, though no library has that sound.
    expect(text).toContain(`does keep_verdict {"allow":["${idOf(LOOSE)}"]} offer it again.`)
    await say(host, { allow: [idOf(LOOSE)] })
    expect(await told(host, { hats: HERE })).not.toContain('was rejected')
  })

  it('is no sound of the package where it is not there, whatever it is called', async () => {
    const { host } = await without()
    await say(host, { reject: ['footstep-gravel'] })
    const text = await told(host, { steps: './footstep-gravel' })
    expect(text).toContain('- parts.steps.sound: There is no "./footstep-gravel".')
    expect(text).not.toContain('was rejected')
  })

  it('is heard once for a piece, where nothing was rejected', async () => {
    const files = withFiles(new Map([[PLACE, LOOSE]]))
    let heard = 0
    const hearFile = (place: string) => {
      heard += 1
      return files.hearFile(place)
    }
    const host = hostWith({ library: undefined, ...files, hearFile })
    expect(await told(host, { hats: PLACE })).toContain('Nothing is wrong with it.')
    expect(heard).toBe(1)
  })
})

describe('a sound that was rejected', () => {
  it('is of two presets of one instrument the one that was no good, and the other is still found', async () => {
    const host = hostWith({ library: undefined })
    const args = { sounds: ['felt-piano: Felt', 'felt-piano: Bare'], as: 'chords' }
    const first = await trialOf(args, host)
    expect(first.text).not.toContain('was rejected')
    const of = await workNamed(first.name, host)
    await say(host, { of, reject: ['2'], said: 'it clacks' })
    const { text } = await callTool(findSoundsTool, { text: 'felt piano', limit: 20 }, host)
    expect(text).toContain('- felt-piano with the preset "Felt": ')
    expect(text).not.toContain('- felt-piano with the preset "Bare"')

    // Whoever names it hears it all the same, and is told what was said of it.
    const again = await trialOf(args, host)
    expect(again.text).toContain(`the same as ${first.name}, so nothing was made`)
    const its = 'felt-piano with the preset "Bare" was rejected ("it clacks")'
    expect(rejectedIn(again.text)).toEqual([`number 2: ${its}`])
    // That comes before all that is said of the trial, and what is said of each is what it was.
    expect(again.text.indexOf(its)).toBeLessThan(again.text.indexOf('ticks come before each'))
    for (const number of [1, 2]) expect(lineOf(again.text, number)).toBe(lineOf(first.text, number))
    const { text: only } = await trialOf({ sounds: ['felt-piano: Bare'], as: 'chords' }, host)
    expect(only).toContain('trial-of-chords@2 is made')
    expect(rejectedIn(only)).toEqual([`number 1: ${its}`])
  })

  it('is told by what took it along, whatever kind of sound it is', async () => {
    const host = hostWith()
    await host.works.keep(workOf('Tap', 1, 'sound'), [mono(tick(0.2))])
    const args = {
      sounds: [
        ...[idOf(SNARE), 'acid-dub-weight', 'felt-piano', 'footstep-gravel', 'tap@1'],
        idOf(CELLO[0]),
      ],
      as: 'percussion',
    }
    const first = await trialOf(args, host)
    expect(first.name).toBe('trial-of-percussion@1')
    expect(first.text).not.toContain('was rejected')
    await say(host, { reject: [idOf(SNARE)], whole: 'folder', said: 'thin' })
    await say(host, { reject: ['acid-bass'], said: 'harsh' })
    await say(host, { reject: ['felt-piano: Felt'], said: 'dull' })
    await say(host, { reject: ['footstep-gravel'], said: 'wet' })
    await say(host, { reject: ['tap@1'], said: 'short' })
    const cello = await celloIn(LIBRARY)
    await say(host, { reject: [cello], said: 'sour' })
    const { text } = await trialOf(args, host)
    expect(rejectedIn(text)).toEqual([
      `number 1: ${idOf(SNARE)} "Snare Crisp" was rejected with the folder "Kit" ("thin")`,
      'number 2: acid-dub-weight was rejected with acid-bass ("harsh")',
      // As it comes, this is the instrument with that preset.
      'number 3: felt-piano with the preset "Felt" was rejected ("dull")',
      'number 4: footstep-gravel "Step on gravel" was rejected ("wet")',
      'number 5: tap@1 "Tap" was rejected ("short")',
      `number 6: ${idOf(CELLO[0])} "Cello C3" was rejected with ${cello} "Cello" ("sour")`,
    ])
    // Where nothing is kept, the library still knows what was said of its own. Where that is
    // another one as well, nothing was rejected.
    const other = { ...host, records: undefined }
    expect(rejectedIn((await trialOf(args, other)).text)).toHaveLength(1)
    const bare = { ...other, library: libraryOf(DISK) }
    expect((await trialOf(args, bare)).text).not.toContain('was rejected')
  })
})

describe('what plays along and was rejected', () => {
  const LEAD = { sounds: ['flute'], as: 'lead' }
  const ALONG = 'From the middle of its place the bass and the piano play along.'
  /** What is said right after how loud it is, up to the sounds. */
  const besideIn = (text: string): string[] =>
    text.split('\n').filter((line) => / plays? along|was rejected/.test(line))

  it('is not heard: another of its kind plays in its place, and the answer says so', async () => {
    const host = hostWith({ library: undefined })
    expect(besideIn((await trialOf(LEAD, host)).text)).toEqual([ALONG])
    await say(host, { reject: ['felt-piano'], said: 'it clacks' })
    const { name, text, sounds, audio } = await trialOf(LEAD, host)
    expect(name).toBe('trial-of-leads@2')
    expect(besideIn(text)).toEqual([
      ALONG,
      'The piano is "prepared-piano: Plain piano" here, since "felt-piano" was rejected.',
    ])
    // Nothing that was rejected is heard, so nothing is to be told before all else.
    expect(text).not.toContain('never to hear this again')
    const flute = bankSound('flute')
    if (!flute) throw new Error('there is no flute')
    const [{ from, to }] = sounds
    const isOut: IsOut = ({ id }) => id === 'felt-piano'
    const [without, usual] = [await passageOf(flute, 'lead', isOut), await passageOf(flute, 'lead')]
    expect(apartFrom(between(audio, from, to), without)).toBeLessThan(-100)
    expect(apartFrom(between(audio, from, to), usual)).toBeGreaterThan(-40)
  })

  it.each([
    ['one preset of it', { reject: ['felt-piano: Felt'] }, 1],
    ['another preset of it', { reject: ['felt-piano: Bare'] }, 0],
    ['the one that would stand in', { reject: ['prepared-piano'] }, 0],
  ])('goes by what was rejected: %s', async (_, no, count) => {
    const host = hostWith({ library: undefined })
    await say(host, { ...no, said: 'no' })
    const { text } = await trialOf(LEAD, host)
    expect(besideIn(text)).toHaveLength(1 + count)
  })

  it('is heard again once it may come back, and no trial is made twice', async () => {
    const host = hostWith({ library: undefined })
    const args = { sounds: ['organ: Harmonium', 'choir'], as: 'pad' }
    const first = await trialOf(args, host)
    await say(host, { reject: ['string-bass'], said: 'it booms' })
    const second = await trialOf(args, host)
    expect(second.name).toBe('trial-of-pads@2')
    const again = await trialOf(args, host)
    expect(again.text).toContain('the same as trial-of-pads@2, so nothing was made')
    expect(besideIn(again.text)).toEqual(besideIn(second.text))
    expect(besideIn(again.text)[1]).toMatch(/^The bass is "[^"]+" here, since "string-bass" was/)
    // Nobody plays the bass, and that is another trial once more.
    await say(host, { reject: ['fm-bass'], said: 'that one as well' })
    const third = await trialOf(args, host)
    expect(third.name).toBe('trial-of-pads@3')
    expect(besideIn(third.text)).toEqual([
      'From the middle of each place the drums play along, the same each time.',
    ])
    await say(host, { allow: ['string-bass', 'fm-bass'] })
    const back = await trialOf(args, host)
    expect(back.text).toContain('the same as trial-of-pads@1, so nothing was made')
    expect(besideIn(back.text)).toEqual(besideIn(first.text))
  })
})

describe('the making of a trial', () => {
  it('makes what is the same for all of them once', async () => {
    const { workers, jobs } = counting()
    await trialOf({ sounds: ['Snare Crisp', 'Hat Thin', 'Click Dry'] }, hostWith({ workers }))
    const made = jobs.filter((job) => job.startsWith('stretch'))
    expect(made.length).toBeGreaterThan(5)
    expect(new Set(made).size).toBe(made.length)
  })

  it('makes nothing again that is held from the trial before', async () => {
    const { workers, jobs } = counting()
    const host = hostWith({ workers })
    await trialOf({ sounds: ['Snare Crisp', 'Hat Thin'], as: 'snare' }, host)
    const before = jobs.filter((job) => job.startsWith('stretch')).length
    await trialOf({ sounds: ['Hat Thin', 'Snare Crisp'], as: 'snare' }, host)
    expect(jobs.filter((job) => job.startsWith('stretch'))).toHaveLength(before)
  })

  it('lets go of what it made where more is held than may be', async () => {
    const held = new HeldRenders(1)
    await trialOf({ sounds: ['Hat Thin'], as: 'hats' }, hostWith({ held }))
    expect(held.bytes).toBe(0)
  })

  it('keeps a report of the whole file, which measure_audio tells', async () => {
    const host = hostWith()
    const { name, audio } = await trialOf({ sounds: ['Snare Crisp', 'Hat Thin'] }, host)
    const { text } = await callTool(measureAudio, { of: name }, host)
    const seconds = audio.channels[0].length / audio.sampleRate
    expect(text).toContain(`${seconds.toFixed(1)} s`)
    expect(text).toContain('no problem found')
  })

  it('keeps nothing on how the file ends, which is where its last passage was cut', async () => {
    const host = hostWith()
    const { name } = await trialOf({ sounds: ['felt-piano', 'organ'], as: 'chords' }, host)
    const found = await host.works.open(name)
    if (!('work' in found)) throw new Error(`there is no ${name}`)
    const { problems, remarks, close = [], whole } = found.work.report
    // Any other sound of that length has an end that is looked at.
    expect(whole.seconds).toBeGreaterThan(12)
    const said = [...problems, ...remarks, ...close].map(({ code }) => code)
    expect(said).not.toContain('sudden_end')
    expect(said).not.toContain('cut_ending')
  })

  it('tells where the file is, where files are written', async () => {
    const host = hostWith()
    const { works } = host
    const files = { audio: ['/made/trial-of-hats@1.wav'], document: '/made/trial-of-hats@1.json' }
    const onDisk: ToolHost = {
      ...host,
      works: { ...works, keep: async (...its) => ({ ...(await works.keep(...its)), files }) },
    }
    const { text } = await call({ sounds: ['Hat Thin'], as: 'hats' }, onDisk)
    expect(text).toContain('file: /made/trial-of-hats@1.wav')
  })

  it('keeps what a sound asks to be said wherever it is heard', async () => {
    const library = {
      ...LIBRARY,
      credit: (id: string) => (id === idOf(HAT) ? 'made by nobody' : undefined),
    }
    const host = hostWith({ library })
    const { name, text } = await trialOf({ sounds: ['Snare Crisp', 'Hat Thin'] }, host)
    expect(text).toContain('to be said wherever it is heard: made by nobody')
    const found = await host.works.open(name)
    expect('work' in found && found.work.report.credits).toEqual(['made by nobody'])
  })
})

describe('one sound alone', () => {
  it('can be heard in its passage as well, and nothing is said of others', async () => {
    const { text, sounds } = await trialOf({ sounds: ['Hat Thin'] })
    expect(sounds).toHaveLength(1)
    expect(text).toContain('1 sound heard as hats')
    expect(text).toContain(
      'Give the person the file, say who else is heard, and ask what they think of it.',
    )
    expect(alongIn(text)).toEqual([
      'From the middle of its place the bass and the piano play along.',
    ])
    expect(text).not.toContain('equally')
    expect(text).not.toContain('which they like')
  })
})
