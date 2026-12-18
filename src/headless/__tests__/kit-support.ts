// What the tests of a kit's drums share: a kit of a library that is made here,
// each of its drums a steady tone of its own, so that it can be told when it is
// heard and when it is gone, and pieces that play it.

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { madeSound } from '../../library/__tests__/made-sounds'
import { soundId } from '../../library/entry'
import { readInstrumentFile } from '../../library/instrument-file'
import { type LibraryInstrument } from '../../library/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type Piece } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { prepare, type PreparedPiece } from '../piece/prepare'
import { type Shelf, shelfSound } from '../piece/shelf'
import { renderStretch, type StretchJob } from '../piece/stretch-job'
import { RATE } from './context-support'
import { STRICT, take, tone } from './piece-support'

/** A recording of a kit: where it lies, which says what it is, and what is in it. */
export interface Drum {
  readonly path: string
  readonly audio: PlanarAudio
}

/** One that sounds evenly from its start to its end, which it comes to without a click. */
export function steady(path: string, hz: number, seconds: number, gain = 0.3): Drum {
  const at = tone(hz, gain)
  return { path, audio: take(seconds, (sec) => at(sec) * Math.min(1, (seconds - sec) / 0.005)) }
}

/** The keys of the drums that the tests strike, and the pitch that each is heard by. */
export const [KICK, CLOSED, PEDAL, OPEN] = [36, 42, 44, 46]
export const HZ: Readonly<Record<number, number>> = {
  ...{ [KICK]: 250, [CLOSED]: 3000, [PEDAL]: 2000, [OPEN]: 1000 },
}
/** How long the open hat rings, and each of the others. */
export const RINGS_SEC = 3
const SHORT_SEC = 0.25

/** The drums of most of these tests, in the order of their keys. */
export const HATS: readonly Drum[] = [
  steady('Dusty/Kick.wav', HZ[KICK], SHORT_SEC),
  steady('Dusty/Hat Closed.wav', HZ[CLOSED], SHORT_SEC),
  steady('Dusty/Hat Pedal.wav', HZ[PEDAL], SHORT_SEC),
  steady('Dusty/Hat Open.wav', HZ[OPEN], RINGS_SEC),
]

/** What the file of a kit says of those drums: the closed hat and the pedal end the open one. */
export const ENDED: readonly string[] = [
  ...[`key=${KICK}`, `key=${CLOSED} group=1`, `key=${PEDAL} group=1`],
  `key=${OPEN} group=2 off_by=1`,
]
/** The same drums with nothing said of that. */
export const PLAIN = ENDED.map((words) => words.replace(/ (group|off_by)=\d+/g, ''))

export interface Kit {
  readonly id: string
  readonly instrument: LibraryInstrument
  readonly shelf: Shelf
}

/** A kit as its file puts it together: a region for each line, which plays the recording at its place. */
export async function kitOf(
  regions: readonly string[] = ENDED,
  drums: readonly Drum[] = HATS,
  name = 'Dusty Kit',
): Promise<Kit> {
  const kept = drums.map(({ path, audio }) => {
    const { channels, sampleRate } = audio
    const seconds = channels[0].length / sampleRate
    const sound = madeSound(path, { seconds, heard: { channels: channels.length, sampleRate } })
    return { entry: { ...sound, id: soundId(channels, sampleRate) }, audio }
  })
  const instrument = await readInstrumentFile(
    regions.map((words, i) => `<region> sample=${i % drums.length}.wav ${words}`).join('\n'),
    'sfz',
    {
      include: () => Promise.resolve(undefined),
      sound: ({ name: called }) => Promise.resolve(kept[parseInt(called, 10)].entry),
    },
    name,
  )
  if (!('zones' in instrument)) throw new Error(JSON.stringify(instrument))
  const of = (id: string) => kept.find(({ entry }) => entry.id === id)
  const shelf: Shelf = {
    get: (id) => (id === instrument.id ? instrument : of(id)?.entry),
    missing: () => Promise.resolve(null),
    audio: (id) => Promise.resolve(of(id)?.audio ?? { channels: [], sampleRate: RATE }),
    credit: () => undefined,
  }
  return { id: instrument.id, instrument, shelf }
}

/** A document that plays some kits, to the letter where it does not say how, 120 beats a minute. */
export async function pieceWith(document: JsonObject, ...kits: readonly Kit[]): Promise<Piece> {
  const { piece, issues } = await checkPiece(
    { title: 'A test', tempo: 120, feel: STRICT, ...document },
    {
      finder: {
        find: async (asked) => {
          const kit = kits.find(({ id }) => id === asked)
          const found = kit && (await shelfSound(kit.shelf, asked))
          return found ?? { wrong: `there is no ${asked}` }
        },
      },
    },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return piece
}

/** A section of one bar that a part called `kit` plays so, with what the document says beside. */
export const barOf = (
  { id }: Kit,
  play: JsonObject | string,
  over: JsonObject = {},
): JsonObject => ({
  parts: { kit: { sound: id, ...(over.part as JsonObject | undefined) } },
  sections: { A: { bars: 1, play: { kit: play } } },
  ...Object.fromEntries(Object.entries(over).filter(([field]) => field !== 'part')),
})

// --- What is played ------------------------------------------------------------------------

/** What each part of a document plays, by its name. */
export async function strokesOf(
  document: JsonObject,
  ...kits: readonly Kit[]
): Promise<Readonly<Record<string, PlayedPart>>> {
  const { parts } = prepare(await pieceWith(document, ...kits), RATE)
  return Object.fromEntries(parts.map(({ played }) => [played.part.name, played]))
}

/** When a drum is struck, one stroke after the other. */
export const struckAt = ({ notes }: PlayedPart, key: number): number[] =>
  notes.filter(({ note }) => note === key).map(({ atSec }) => atSec)

/** For how long each of those strokes sounds, as whoever reads what a part plays is told. */
export const lastsFor = ({ notes }: PlayedPart, key: number): number[] =>
  notes
    .filter(({ note }) => note === key)
    .map(({ durSec, ringsSec = durSec }) => Math.max(durSec, ringsSec))

// --- What is heard ------------------------------------------------------------------------------

export interface HeardPart {
  readonly played: PlayedPart
  readonly jobs: readonly StretchJob[]
  /** One side of it from the start of the piece on, and one round of it in one that loops. */
  readonly left: Float32Array
}

/** Every part of a prepared piece as it sounds by itself, by its name. */
export async function heardIn({ parts, lap }: PreparedPiece): Promise<Record<string, HeardPart>> {
  const heard: Record<string, HeardPart> = {}
  for (const { played, work } of parts) {
    const jobs: StretchJob[] = []
    const made: { at: number; channel: Float32Array }[] = []
    for (const { job, stretch } of work) {
      const asked = await job()
      const { audio } = await renderStretch(asked, { sliceMs: 0 })
      jobs.push(asked)
      made.push({ at: stretch.at, channel: audio.channels[0] })
    }
    const ends = made.map(({ at, channel }) => at + channel.length)
    const left = new Float32Array(lap ?? Math.max(...ends))
    for (const { at, channel } of made) {
      channel.forEach((x, i) => {
        left[lap ? (at + i) % lap : at + i] += x
      })
    }
    heard[played.part.name] = { played, jobs, left }
  }
  return heard
}

/** The part `kit` of a document as it sounds. */
export async function hear(document: JsonObject, ...kits: readonly Kit[]): Promise<HeardPart> {
  const { kit } = await heardIn(prepare(await pieceWith(document, ...kits), RATE))
  return kit
}

/** How much there is of a pitch in the so many seconds around one, in dB. */
export function pitchAt(x: Float32Array, hz: number, sec: number, seconds = 0.004): number {
  const count = Math.round(seconds * RATE)
  const from = Math.round(sec * RATE) - (count >> 1)
  let [re, im, all] = [0, 0, 0]
  for (let i = 0; i < count; i += 1) {
    const weight = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / count)
    const phase = (2 * Math.PI * hz * i) / RATE
    const value = (x[from + i] ?? 0) * weight
    re += value * Math.cos(phase)
    im -= value * Math.sin(phase)
    all += weight
  }
  return 20 * Math.log10((2 * Math.hypot(re, im)) / all + 1e-9)
}

/** How many taps the filter under this has: it hears as much of the time around each frame as 2 ms are. */
const TAPS = 97

/** What there is over a pitch in the so many seconds from one on, in dB: a click is there, and the tones of these kits are not. */
export function levelOver(x: Float32Array, hz: number, from: number, seconds: number): number {
  const middle = (TAPS - 1) / 2
  const turn = (2 * Math.PI * hz) / RATE
  const taps = Float64Array.from({ length: TAPS }, (_, i) => {
    const n = i - middle
    const low = n === 0 ? turn / Math.PI : Math.sin(turn * n) / (Math.PI * n)
    const around = (2 * Math.PI * i) / (TAPS - 1)
    // What is left of a sound once all that is under the pitch is taken away.
    return (n === 0 ? 1 : 0) - low * (0.42 - 0.5 * Math.cos(around) + 0.08 * Math.cos(2 * around))
  })
  const [first, count] = [Math.round(from * RATE), Math.round(seconds * RATE)]
  let power = 0
  for (let i = first; i < first + count; i += 1) {
    let sum = 0
    for (let n = 0; n < TAPS; n += 1) sum += taps[n] * (x[i + middle - n] ?? 0)
    power += sum * sum
  }
  return 10 * Math.log10(power / count + 1e-18)
}
