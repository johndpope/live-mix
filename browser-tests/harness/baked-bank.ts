// The page side of the check that a game has in a browser what a bake wrote for
// it: the files of a baked bank, read by the browser's own decoder and played by
// the engine of a game. Each thing in the bank is a tone, so that it can be
// told from the others in what is heard.

import {
  type BankFile,
  createGameAudio,
  type GameAudio,
  type GameBank,
} from '@kieranklaassen/live-mix/game'

/** How often the engine looks at what is due while a render is made, in seconds. */
const LOOK = 0.05

type Cue = readonly [at: number, act: (audio: GameAudio) => void]

const bankAt = async (base: string): Promise<GameBank> =>
  (await (await fetch(`${base}bank.json`)).json()) as GameBank

/** What a game of so many seconds is heard as, on the left, where `bank` is played and these things happen. */
async function heard(
  base: string,
  bank: GameBank,
  seconds: number,
  cues: readonly Cue[],
  sampleRate = 48_000,
): Promise<Float32Array> {
  const context = new OfflineAudioContext(2, seconds * sampleRate, sampleRate)
  const looks = new Set<() => void>()
  const audio = createGameAudio({
    ...{ bank, base, context: () => context },
    clock: {
      now: () => context.currentTime,
      every(_, look) {
        looks.add(look)
        return () => looks.delete(look)
      },
    },
  })
  const { music = {}, ambience = {}, sounds = {}, lines = {} } = bank
  const names = { music, ambience, sounds, lines }
  await audio.prepare(
    Object.fromEntries(Object.entries(names).map(([kind, its]) => [kind, Object.keys(its)])),
  )
  audio.wake()
  for (let count = 0; count < seconds / LOOK - 1; count += 1) {
    const time = count * LOOK
    void context.suspend(time).then(() => {
      for (const [at, act] of cues) if (at > time - LOOK + 1e-6 && at <= time + 1e-6) act(audio)
      for (const look of [...looks]) look()
      return context.resume()
    })
  }
  const rendered = await context.startRendering()
  const { missing } = audio.state()
  if (missing.length > 0) throw new Error(missing.join(' '))
  return rendered.getChannelData(0)
}

/** How much of a tone is heard from one second to another, in dB under one that peaks at 1. */
function toneDb(samples: Float32Array, hz: number, from: number, to: number): number {
  const [first, last] = [Math.round(from * 48_000), Math.round(to * 48_000)]
  let [along, across] = [0, 0]
  for (let i = first; i < last; i += 1) {
    const share = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - first)) / (last - first))
    const turn = (2 * Math.PI * hz * i) / 48_000
    along += share * samples[i] * Math.cos(turn)
    across += share * samples[i] * Math.sin(turn)
  }
  return 20 * Math.log10((4 * Math.hypot(along, across)) / (last - first))
}

/** How a page gets on that hands in nothing but the bank, on a context that sounds. */
export async function playBakedBank(base: string): Promise<{
  running: string
  music: string | null
  played: Record<string, number>
  missing: string[]
}> {
  const audio = createGameAudio({ bank: await bankAt(base), base })
  audio.music('village')
  await audio.prepare()
  audio.wake()
  const isPlaying = (): boolean => {
    const { running, music } = audio.state()
    return running === 'running' && music.playing !== null
  }
  while (!isPlaying()) await new Promise((resolve) => setTimeout(resolve, 20))
  audio.play('door')
  const { running, music, played, missing } = audio.state()
  await audio.dispose()
  return { running, music: music.playing, played, missing }
}

/** How loud each tone of the bank is before a line, under it, and where a door is heard, in dB. */
export async function hearBakedBank(
  base: string,
  tones: Readonly<Record<string, number>>,
): Promise<Record<'before' | 'door' | 'line', Record<string, number>>> {
  const samples = await heard(base, await bankAt(base), 12, [
    [0, (audio) => audio.music('village')],
    [0, (audio) => audio.ambience('night')],
    [8, (audio) => audio.play('door')],
    [9, (audio) => audio.say('welcome')],
  ])
  const at = (from: number, to: number) =>
    Object.fromEntries(
      Object.entries(tones).map(([name, hz]) => [name, toneDb(samples, hz, from, to)]),
    )
  return { before: at(7, 8), door: at(8, 8.5), line: at(10, 11) }
}

/** The sound in a file of a bank, as the engine cuts it out of what the browser decodes. */
async function soundOf(base: string, { url, start, frames }: BankFile): Promise<Float32Array> {
  const context = new OfflineAudioContext(2, 1, 48_000)
  const decoded = await context.decodeAudioData(await (await fetch(base + url)).arrayBuffer())
  return decoded.getChannelData(0).slice(start, start + frames)
}

/** The files of the first phrase of the music, the one of each layer by its name. */
async function phraseAt(base: string): Promise<Readonly<Record<string, BankFile>>> {
  const { music } = await bankAt(base)
  const files = music?.village.phrases?.[0].files
  if (!files) throw new Error(`There is no phrase in ${base}.`)
  return files
}

export interface PhraseMeasure {
  /** How much later it is than its WAV, in milliseconds: less than 0 where it is early. */
  lateMs: number
  /** How far what differs is under the WAV then, in dB. */
  under: number
  /** By how many frames it is shorter. */
  short: number
}

/** How a phrase that was packed lies beside the same one as WAV, for each of its layers. */
export async function measurePackedPhrase(
  base: string,
  wav: string,
): Promise<Record<string, PhraseMeasure>> {
  const [packed, plain] = [await phraseAt(base), await phraseAt(wav)]
  const measured: Record<string, PhraseMeasure> = {}
  for (const [layer, file] of Object.entries(plain)) {
    const [its, whole] = [await soundOf(base, packed[layer]), await soundOf(wav, file)]
    let best = { late: 0, off: Infinity }
    let power = 0
    for (const sample of whole) power += sample ** 2
    // Up to four milliseconds to each side.
    for (let late = -192; late <= 192; late += 1) {
      let off = 0
      for (let i = 192; i < whole.length - 192; i += 1) off += (its[i + late] - whole[i]) ** 2
      if (off < best.off) best = { late, off }
    }
    measured[layer] = {
      lateMs: best.late / 48,
      under: 10 * Math.log10(power / best.off),
      short: whole.length - its.length,
    }
  }
  return measured
}

export interface BedMeasure {
  /** How much quieter the quietest fiftieth of a second is than most of them are, in dB. */
  gap: number
  /** How much sharper the sharpest bend is than the sharpest in most fiftieths of a second are. */
  click: number
}

/**
 * How the bed goes round, over the last three of its rounds. `whole` has it go
 * round with all that is in its file, as a game would that did not read where
 * the sound lies in it.
 */
export async function measureBakedBed(
  base: string,
  { whole = false, sampleRate = 48_000 } = {},
): Promise<BedMeasure> {
  const bank = await bankAt(base)
  const file = bank.ambience?.night.beds?.wind.files?.[0]
  if (!file) throw new Error(`There is no bed in ${base}.`)
  const all = { night: { beds: { wind: { files: [{ ...file, start: 0, frames: 1e9 }] } } } }
  const samples = await heard(
    base,
    { format: 1, ambience: whole ? all : { night: bank.ambience?.night ?? {} } },
    16,
    [[0, (audio) => audio.ambience('night')]],
    sampleRate,
  )
  const step = sampleRate / 50
  const stretches = Array.from({ length: Math.floor((6 * sampleRate) / step) }, (_, i) => {
    const from = 10 * sampleRate + i * step
    let [power, bend] = [0, 0]
    for (let at = from; at < from + step && at < samples.length - 1; at += 1) {
      power += samples[at] ** 2
      bend = Math.max(bend, Math.abs(samples[at - 1] - 2 * samples[at] + samples[at + 1]))
    }
    return { power, bend }
  })
  const inOrder = (values: number[]): number[] => values.sort((a, b) => a - b)
  const powers = inOrder(stretches.map(({ power }) => power))
  const bends = inOrder(stretches.map(({ bend }) => bend))
  const middle = Math.floor(stretches.length / 2)
  return {
    gap: 10 * Math.log10(powers[middle] / powers[0]),
    click: bends[bends.length - 1] / bends[middle],
  }
}
