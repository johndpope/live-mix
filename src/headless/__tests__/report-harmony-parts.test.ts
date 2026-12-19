// What the tone check is given of a finished piece: each part as it is in the
// file, with its level, its moves and its place, and the notes that are known
// of it. It has to be what that part is when it is rendered alone.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { type PartSound } from '../piece/format'
import { mixOf } from '../piece/mix'
import { type RenderedPiece, renderPiece } from '../piece/render'
import { gainOf } from '../piece/series'
import { reportPiece } from '../report'
import { inTurn, partsHeard, sidesOf } from '../report/harmony-parts'
import { type PartHeard } from '../report/harmony-scene'
import { thinnedTo, TONE_FRAME, type TonesJob } from '../report/tones'
import { maxOf } from '../report/tones-figures'
import { hiss, pieceOf, recording, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Three partials of 220 Hz, which is A3, for as long as it lasts, and a little more of them on the left. */
const HUM = recording(
  'hum',
  {
    seconds: 8,
    note: 57,
    takes: () => {
      const { channels, sampleRate } = take(
        8,
        (sec) => tone(220, 0.2)(sec) + tone(440, 0.1)(sec) + tone(660, 0.05)(sec),
      )
      const [left] = channels
      return Promise.resolve([{ channels: [left, left.map((x) => 0.6 * x)], sampleRate }])
    },
  },
  { role: 'pad' },
)
const KNOCK = recording(
  'knock',
  { seconds: 0.1, takes: () => Promise.resolve([take(0.1, hiss(0.3))]) },
  { role: 'percussion' },
)
const NOTHING = recording('nothing', {
  ...{ seconds: 8, note: 57 },
  takes: () => Promise.resolve([take(8, () => 0)]),
})

const made = async (document: JsonObject): Promise<RenderedPiece> => {
  const asked = { feel: STRICT, mix: { loudness: -26 }, ...document }
  return renderPiece(await pieceOf(asked, HUM, KNOCK, NOTHING), { sliceMs: 0 })
}

/** The sound of a part in the file, and how far what is left lies under it once the part as it is rendered alone is taken from it, in dB. */
async function beside(rendered: RenderedPiece, name: string): Promise<number> {
  const part = rendered.parts.find((each) => each.part.name === name)
  if (!part) throw new Error(`no part is named ${name}`)
  const alone = await mixOf(
    rendered.prepared,
    rendered.parts.map((each) => (each === part ? each : { ...each, sounds: [] })),
    { sliceMs: 0 },
  )
  const { sides, gain } = sidesOf(rendered, part)
  const wanted = thinnedTo(alone)
  let [power, apart] = [0, 0]
  wanted.forEach((side, c) =>
    side.forEach((value, n) => {
      const there = gainOf(rendered.gainDb) * value
      power += there ** 2
      apart += (gain * (sides[c][n] ?? 0) - there) ** 2
    }),
  )
  expect(power).toBeGreaterThan(0)
  return 10 * Math.log10(apart / power)
}

/** Workers that write down in `went` what they are asked for, and what they are done with. */
function watched(went: string[] = []): { readonly workers: Workers; readonly went: string[] } {
  const run = (async (name, input, asked) => {
    went.push(name)
    const answer = await inline.run(name, input, asked)
    went.push(`${name} is done`)
    return answer
  }) as Workers['run']
  return { workers: { width: 4, run }, went }
}

describe('the sound of a part in the file', () => {
  it('is what it is alone, with its level, its moves, its group and its place', async () => {
    const rendered = await made({
      parts: {
        low: { sound: 'hum', level: -3, pan: 0.5, group: 'back' },
        high: { sound: 'hum', pan: -0.4 },
      },
      groups: { back: { level: -4 } },
      sections: {
        A: {
          bars: 4,
          play: { low: 'A2:4 | A2:4 | r:4 | E3:4', high: 'r:1 A4:3 | C5:4 | r:4 | E5:2 r:2' },
          moves: {
            'low.level': [-12, 0],
            'high.pan': [-1, 1],
            'back.level': [0, -6],
            'mix.level': [0, -10],
          },
        },
      },
    })
    expect(await beside(rendered, 'low')).toBeLessThan(-45)
    expect(await beside(rendered, 'high')).toBeLessThan(-45)
  })

  it('steps back where the part does', async () => {
    const rendered = await made({
      parts: { low: { sound: 'hum', duck: { by: 'knocks', down: 20, back: 1 } }, knocks: 'knock' },
      sections: {
        A: { bars: 2, play: { low: 'A2:8', knocks: { steps: 'x.......x.......' } } },
      },
    })
    expect(await beside(rendered, 'low')).toBeLessThan(-30)
  })

  it('steps back for each of several parts where it makes room for all of them', async () => {
    const rendered = await made({
      parts: {
        low: { sound: 'hum', duck: { by: ['knocks', 'hits'], down: 20, back: 1 } },
        ...{ knocks: 'knock', hits: 'knock' },
      },
      sections: {
        A: {
          bars: 2,
          play: {
            low: 'A2:8',
            knocks: { steps: 'x...............' },
            hits: { steps: '........x.......' },
          },
        },
      },
    })
    expect(await beside(rendered, 'low')).toBeLessThan(-30)
  })

  it('is as loud as it is there where the mix is turned up on its way to its effects', async () => {
    const rendered = await made({
      // One that changes nothing as it stands.
      mix: { loudness: -26, into: -12, effects: ['eq3'] },
      parts: { low: 'hum' },
      sections: { A: { bars: 2, play: { low: 'A2:8' } } },
    })
    expect(Math.abs(20 * Math.log10(rendered.up))).toBeGreaterThan(3)
    expect(await beside(rendered, 'low')).toBeLessThan(-45)
  })

  it('is turned up and down while it rests, and on the right where only the left does', async () => {
    // In every two seconds one beat on both sides, one on the right alone, and two with nothing or next to nothing.
    const halting = (name: string, nothing: number): PartSound =>
      recording(name, {
        ...{ seconds: 8, note: 57 },
        takes: () => {
          const { channels, sampleRate } = take(8, tone(220, 0.2))
          const sides = [0.5, 1].map((until) =>
            channels[0].map((x, i) => ((i / sampleRate) % 2 < until ? x : nothing)),
          )
          return Promise.resolve([{ channels: sides, sampleRate }])
        },
      })
    const asked = {
      ...{ feel: STRICT, mix: { loudness: -26 }, parts: { still: 'still', nearly: 'nearly' } },
      sections: {
        A: {
          bars: 4,
          play: { still: 'A3:16', nearly: 'A3:16' },
          moves: Object.fromEntries(
            ['still', 'nearly'].flatMap((name) => [
              [`${name}.level`, [-40, 0]],
              [`${name}.pan`, [-1, 1]],
            ]),
          ),
        },
      },
    }
    const piece = await pieceOf(asked, halting('still', 0), halting('nearly', 1e-9))
    const rendered = await renderPiece(piece, { sliceMs: 0 })
    const [still, nearly] = rendered.parts.map((part) => sidesOf(rendered, part))
    expect(still.gain).toBeCloseTo(nearly.gain, 6)
    still.sides.forEach((side, c) => {
      expect(side.filter((x) => x === 0).length).toBeGreaterThan(0.4 * side.length)
      expect(maxOf(side.map((x, n) => Math.abs(x - nearly.sides[c][n])))).toBeLessThan(1e-6)
    })
  })

  it('goes round where the piece does', async () => {
    const rendered = await made({
      loop: true,
      parts: { low: { sound: 'hum', effects: ['tape-echo'] } },
      sections: { A: { bars: 2, play: { low: 'r:6 A3:2' } } },
    })
    expect(await beside(rendered, 'low')).toBeLessThan(-45)
    // What is struck last echoes over the first beats.
    const { sides, gain } = sidesOf(rendered, rendered.parts[0])
    const early = Math.max(...sides[0].subarray(0, 6000).map(Math.abs))
    expect(gain * early).toBeGreaterThan(0.001)
  })
})

describe('what is heard in the parts of a piece', () => {
  /** The notes of a part that are heard, in the order they begin. */
  const notesOf = ({ tones }: PartHeard): number[] =>
    [...tones]
      .sort((a, b) => a.from - b.from || a.note - b.note)
      .map(({ note }) => Math.round(note))

  it('is what they play, each at its time', async () => {
    const asked: Record<string, TonesJob> = {}
    const names: string[] = []
    const workers: Workers = {
      width: 2,
      run: (name, input, run) => {
        names.push(name)
        asked[names.length] = input as TonesJob
        // Nobody needs its sound any more once it is heard.
        expect(run?.gives).toBe(asked[names.length].sides)
        return inline.run(name, input, run)
      },
    }
    const rendered = await made({
      parts: { keys: 'tine-piano', cut: { sound: 'hum' }, kit: 'drum-kit', hit: 'knock' },
      sections: {
        A: {
          bars: 2,
          play: {
            keys: '[C4 E4]:4 | F4:4',
            cut: { cut: '1s-3s', at: 4 },
            kit: { steps: { hat: 'x...x...x...x...' } },
            hit: { steps: 'x...............' },
          },
        },
      },
    })
    const parts = await partsHeard(rendered, workers, {})
    expect(parts.map(({ name, struck }) => [name, struck])).toEqual([
      ...[['keys', false] as const, ['cut', false] as const],
      ...[['kit', true] as const, ['hit', true] as const],
    ])
    const [keys, cut, kit, hit] = parts
    expect(notesOf(keys)).toEqual([60, 64, 65])
    expect(notesOf(cut)).toEqual([57])
    // Bar 2 begins after two seconds.
    expect(Math.abs(cut.tones[0].from * TONE_FRAME - 2)).toBeLessThan(0.1)
    expect([...kit.tones, ...hit.tones]).toEqual([])
    // Only of an instrument that has keys is it known what it is to sound.
    expect(names).toEqual(['tones', 'tones', 'tones', 'tones'])
    expect(Object.values(asked).filter(({ notes }) => notes !== undefined)).toHaveLength(1)
  })

  it('is not listened to again where only how loud it is was changed', async () => {
    let asked = 0
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        asked += 1
        return inline.run(name, input, run)
      },
    }
    const madeAt = (level: number, note = 'A2'): Promise<RenderedPiece> =>
      made({
        parts: { low: { sound: 'hum', level }, high: 'hum' },
        sections: {
          A: {
            bars: 2,
            play: { low: `${note}:8`, high: 'A3:4 C4:4' },
            moves: { 'low.level': [-6, 0] },
          },
        },
      })
    const [first, second] = [await madeAt(0), await madeAt(-9)]
    const [low, high] = await partsHeard(first, workers, {})
    expect(asked).toBe(2)
    const [softer, same] = await partsHeard(second, workers, {})
    expect(asked).toBe(2)

    // How far each is turned up in the file, beside its own level.
    const [lowBy, highBy] = first.parts.map(
      ({ gain }, n) =>
        20 * Math.log10(second.parts[n].gain / gain) +
        second.gainDb -
        first.gainDb -
        (n === 0 ? 9 : 0),
    )
    expect(Math.abs(highBy)).toBeGreaterThan(0.2)
    expect(same.tones[0].level[10] - high.tones[0].level[10]).toBeCloseTo(highBy, 3)
    expect(softer.tones[0].level[10] - low.tones[0].level[10]).toBeCloseTo(lowBy, 3)
    expect(softer.tones[0].partials[1] - low.tones[0].partials[1]).toBeCloseTo(lowBy, 3)
    expect(10 * Math.log10(softer.power[60] / low.power[60])).toBeCloseTo(lowBy, 2)

    await partsHeard(await madeAt(0, 'B2'), workers, {})
    expect(asked).toBe(3)
  })

  describe('is held', () => {
    /** How often workers are asked for some parts, each with a sound of its own, where what they answer takes so many bytes a part. */
    type Asking = (from: number, count: number, bytes: number) => Promise<number>

    const asking = async (): Promise<Asking> => {
      const rendered = await made({
        parts: { hit: 'knock' },
        sections: { A: { bars: 1, play: { hit: { steps: 'x...............' } } } },
      })
      const [part] = rendered.parts
      let [asked, power] = [0, new Float32Array(1)]
      const run = (() => {
        asked += 1
        return Promise.resolve({ tones: [], adds: [], lean: 0, added: [], power })
      }) as unknown as Workers['run']
      const workers: Workers = { width: 1, run }
      return async (from, count, bytes) => {
        const before = asked
        power = new Float32Array(bytes / 4)
        const parts = Array.from({ length: count }, (_, i) => {
          const audio = { channels: [Float32Array.of(1 + from + i)], sampleRate: 48_000 }
          const [sound] = part.sounds
          return { ...part, sounds: [{ ...sound, at: 0, made: { ...sound.made, audio } }] }
        })
        await partsHeard({ ...rendered, parts }, workers, {})
        return asked - before
      }
    }

    it('until all of it takes 100 MB, and longest where it was asked for last', async () => {
      const askedFor = await asking()
      expect(await askedFor(0, 100, 1e6)).toBe(100)
      expect(await askedFor(0, 1, 1e6)).toBe(0)
      // One more, and the second of them has to go.
      expect(await askedFor(100, 1, 1e6)).toBe(1)
      expect(await askedFor(0, 1, 1e6)).toBe(0)
      expect(await askedFor(1, 1, 1e6)).toBe(1)
      // Of short ones there are many more.
      expect(await askedFor(200, 900, 1e5)).toBe(900)
      expect(await askedFor(200, 900, 1e5)).toBe(0)
    })

    it('of every part of the piece at hand, however much that is', async () => {
      const askedFor = await asking()
      expect(await askedFor(0, 3, 4e7)).toBe(3)
      expect(await askedFor(0, 3, 4e7)).toBe(0)
      // Another piece takes the place of the first two.
      expect(await askedFor(3, 1, 4e7)).toBe(1)
      expect(await askedFor(2, 1, 4e7)).toBe(0)
      expect(await askedFor(0, 2, 4e7)).toBe(2)
    })
  })

  it('is heard of fewer parts at once where they are long, for what each second of them takes', async () => {
    /** How many of four parts are heard at once, where each of them sounds for so many seconds. */
    const mostAt = async (seconds: number, width = 8): Promise<number> => {
      const heard: number[] = []
      let [now, most] = [0, 0]
      await inTurn([0, 1, 2, 3], { width, secondsOf: () => seconds }, async (part) => {
        now += 1
        most = Math.max(most, now)
        await new Promise((done) => setImmediate(done))
        now -= 1
        heard.push(part)
      })
      expect(heard).toEqual([0, 1, 2, 3])
      return most
    }
    expect(await mostAt(60)).toBe(3)
    expect(await mostAt(300)).toBe(2)
    expect(await mostAt(500)).toBe(1)
    expect(await mostAt(900)).toBe(1)
    expect(await mostAt(60, 1)).toBe(1)
  })

  it('is heard of one part while the next is made ready, which is done once', async () => {
    const rendered = await made({
      parts: { low: 'hum', mid: 'hum', high: 'hum' },
      sections: { A: { bars: 1, play: { low: 'A2:4', mid: 'C3:4', high: 'E3:4' } } },
    })
    const went: string[] = []
    // How far a part is turned up is asked for where its sound is made ready, and nowhere else.
    const parts = rendered.parts.map((part) => ({
      ...part,
      get gain() {
        went.push(`${part.part.name} is ready`)
        return part.gain
      },
    }))
    const { workers } = watched(went)
    const heard = await partsHeard({ ...rendered, parts }, { ...workers, width: 1 }, {})
    expect(heard.map(({ name }) => name)).toEqual(['low', 'mid', 'high'])
    expect(went).toEqual([
      ...['low is ready', 'tones', 'mid is ready', 'tones is done'],
      ...['tones', 'high is ready', 'tones is done'],
      ...['tones', 'tones is done'],
    ])
  })

  it('ends with what went wrong as the next part was made ready, whatever becomes of the one before', async () => {
    const rendered = await made({
      parts: { low: 'hum', high: 'hum' },
      sections: { A: { bars: 1, play: { low: 'A2:4', high: 'E3:4' } } },
    })
    const [low, high] = rendered.parts
    const broken = {
      ...high,
      get gain(): number {
        throw new Error('no room for the next')
      },
    }
    const run = (() => Promise.reject(new Error('no room for it'))) as Workers['run']
    const hearing = partsHeard({ ...rendered, parts: [low, broken] }, { width: 1, run }, {})
    await expect(hearing).rejects.toThrow('no room for the next')
  })

  it('is asked no further once nobody wants it, and nothing is made of what was heard', async () => {
    const rendered = await made({
      parts: { low: 'hum', high: 'hum' },
      sections: { A: { bars: 1, play: { low: 'A2:4', high: 'E3:4' } } },
    })
    for (const last of [1, 2]) {
      const calls = new AbortController()
      let asked = 0
      const workers: Workers = {
        width: 1,
        run: (name, input, run) => {
          asked += 1
          if (asked === last) calls.abort(new Error('nobody waits for it'))
          return inline.run(name, input, run)
        },
      }
      const { signal } = calls
      await expect(partsHeard(rendered, workers, { signal })).rejects.toThrow('nobody waits for it')
      expect(asked).toBe(last)
    }
  })

  it('goes on at the start where a note is held over the end of a piece that goes round', async () => {
    const rendered = await made({
      loop: true,
      parts: { keys: 'flute' },
      sections: { A: { bars: 2, play: { keys: { notes: [[6, 3, 'A4', 100]] } } } },
    })
    const [{ tones }] = await partsHeard(rendered, inline, {})
    expect(notesOf({ tones } as PartHeard)).toEqual([69, 69])
    const [first, last] = [...tones].sort((a, b) => a.from - b.from)
    expect(first.from).toBeLessThan(4)
    expect(Math.abs(last.from * TONE_FRAME - 3)).toBeLessThan(0.1)
    // The one at the start has sounded for the last of the four seconds by then.
    expect([first.since, last.since]).toEqual([-1 / TONE_FRAME, undefined])
  })
})

describe('the report on a piece', () => {
  const document = {
    parts: { low: 'hum' },
    sections: { A: { bars: 1, play: { low: 'A2:4' } } },
  }

  it('has the parts heard while the whole is measured', async () => {
    const { workers, went } = watched()
    await reportPiece(await made(document), document, { workers })
    expect(went).toEqual(['measure', 'tones', 'measure is done', 'tones is done'])
  })

  it('has them heard after that where the piece is so soft that it may be silent', async () => {
    const { workers, went } = watched()
    const rendered = await made(document)
    const channels = rendered.audio.channels.map((channel) => channel.map((value) => 0.03 * value))
    const soft = { ...rendered, audio: { ...rendered.audio, channels } }
    await reportPiece(soft, document, { workers })
    expect(went).toEqual(['measure', 'measure is done', 'tones', 'tones is done'])
  })

  it('has nothing heard of a piece that is silent', async () => {
    const { workers, went } = watched()
    await reportPiece(await made({ ...document, parts: { low: 'nothing' } }), document, { workers })
    expect(went).toEqual(['measure', 'measure is done'])
  })

  it('ends with what went wrong as it was measured, whatever becomes of its parts', async () => {
    const run = ((name) => Promise.reject(new Error(`no room for ${name}`))) as Workers['run']
    const report = reportPiece(await made(document), document, { workers: { width: 4, run } })
    await expect(report).rejects.toThrow('no room for measure')
  })
})
