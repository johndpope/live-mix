// A recording of single notes that somebody played for an instrument. What is said of it
// has the call that makes the instrument, and here that call is sent as it stands and a
// tune is played on what comes of it. What is no such recording is not told to be one.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { checkPiece } from '../../headless/piece'
import { readPiece } from '../../headless/sheet'
import { apartSaid, orAsInstrument } from '../../headless/tools/as-instrument'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { soundFinder } from '../../headless/tools/finder'
import { labelSound } from '../../headless/tools/label-sound'
import { makeInstrument } from '../../headless/tools/make-instrument'
import { makeMusic } from '../../headless/tools/make-music'
import { onlyLetRun } from '../../headless/tools/only-let-run'
import { readNotes } from '../../headless/tools/read-notes'
import { callTool, type HeadlessTool } from '../../headless/tools/tool'
import {
  harmonics,
  hertz,
  laid,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { type Playing } from '../../library/playing'
import { type LibrarySound } from '../../library/types'
import { type Attic, atticOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

/** Notes that are blown for so long each, one every `every` seconds. */
const blown = (
  keys: readonly number[],
  every: number,
  seconds: number,
  [first, last] = [0.3, 0.5],
): Float32Array =>
  laid(
    keys.length * every + last,
    keys.map((key, i) => {
      const swell = (sec: number): number =>
        Math.min(1, sec / 0.06, Math.max(0, (seconds - sec) / 0.12))
      return [first + i * every, shaped(tone(seconds, hertz(key), harmonics(1, 6)), swell), 0.4]
    }),
  )

const SCALE = [69, 72, 76, 81]

let attic: Attic
beforeAll(async () => {
  readAssetsFromSource()
  attic = await atticOf({
    'Takes/reed pipe, by the window.wav': () => blown(SCALE, 2.4, 1.6),
    'Takes/hummed on the stairs.wav': () => blown([69, 72, 71, 69, 76, 74, 72, 71], 0.8, 0.8),
    'Takes/one long note.wav': () => blown([69], 6, 5),
    // A tune whose notes stand alone as well: it turns up and down as no row for an instrument does.
    'Takes/slow song on the stairs.wav': () => blown([69, 72, 71, 69, 76, 72, 74, 71], 1.6, 1),
    'Takes/one pipe five times.wav': () => blown([69, 69, 69, 69, 69], 1.6, 1),
    // Each of its notes stands alone and is higher than the one before, and they are one call all the same.
    'Takes/call over the water.wav': () => blown([57, 62, 66, 69, 74], 0.9, 0.45),
    'Takes/pipe from the first beat.wav': () => blown(SCALE, 2.4, 1.6, [0, 0.5]),
    'Takes/pipe that goes round.wav': () => blown(SCALE, 2.5, 1.6),
    'Takes/pipe for over a minute.wav': () => blown([57, 60, 64, 69, 72, 76, 81, 84], 8, 5),
    'Takes/hand bell.wav': () => {
      const parts = [
        [0.5, 0.5] as const,
        [1, 0.8] as const,
        [1.19, 0.6] as const,
        [2, 0.8] as const,
      ]
      return laid(8, [[0.2, shaped(tone(7.5, 523, parts), (sec) => Math.exp(-sec / 1.5)), 0.4]])
    },
    // Each of its notes stands alone as well, and it goes round by a beat.
    'Beats/pipe line 120 bpm.wav': () => blown(SCALE, 1, 0.6, [0, 0]),
    'Beats/old break 120 bpm.wav': () =>
      laid(
        4,
        Array.from({ length: 8 }, (_, i) => [
          i / 2,
          i % 2 ? tick(0.2, 0.6, 3) : thump(110, 49, 0.4),
        ]),
      ),
  })
})
afterAll(async () => {
  setAssetReader(undefined)
  await attic.close()
})

const said = async (tool: HeadlessTool, sent: JsonObject): Promise<string> => {
  const { text, failed } = await callTool(tool, sent, attic.host)
  expect(failed, text).toBeUndefined()
  return text
}

/** The arguments of the call that an answer gives. */
const callIn = (text: string): JsonObject => {
  const [, sent] = /make_instrument with (\{.*?\})/.exec(text) ?? []
  expect(sent, text).toBeDefined()
  return JSON.parse(sent) as JsonObject
}

/** What the library knows of a recording. */
const known = async (of: string): Promise<LibrarySound> => {
  const [id] = /lib:\w+/.exec(await said(readNotes, { of })) ?? []
  const its = attic.host.library?.get(id ?? '')
  if (its?.type !== 'sound') throw new Error(`There is no ${of}.`)
  return its
}

describe('a recording of single notes', () => {
  it('is read as one that can be an instrument, with a call that works as it stands', async () => {
    const text = await said(readNotes, { of: 'reed pipe, by the window' })
    expect(text).toContain('Each of its notes stands alone, so it can be an instrument')
    const call = callIn(text)
    expect(call).toMatchObject({ name: 'my reed pipe' })

    expect(await said(makeInstrument, call)).toContain('- keys: A4, C5, E5, A5.')
    const [, part] = /A part then has (\{.*?\})/.exec(text) ?? []
    const tune = await said(makeMusic, {
      piece: {
        ...{ title: 'Slow tune', tempo: 60, form: 'A' },
        parts: { reed: { ...(JSON.parse(part) as JsonObject), role: 'lead' } },
        sections: { A: { bars: 2, play: { reed: 'A4:3 B4:1 | D5:4' } } },
      },
    })
    expect(tune).toContain('slow-tune@1 is made.')
    expect(tune).toContain('| 3 | A4 to D5 |')
  })

  it('is described with that as the third way to play it', async () => {
    const text = await said(describeSoundsTool, { sounds: ['reed pipe, by the window'] })
    expect(text).toMatch(
      /"hold":true.* or \{"cut":.* or where it is single notes one after the other, /,
    )
    expect(callIn(text)).toEqual(callIn(await said(readNotes, { of: 'reed pipe, by the window' })))
  })

  it('is none that goes by a tempo, whatever its notes are', async () => {
    const [take, loop] = [await known('reed pipe, by the window'), await known('pipe line 120 bpm')]
    expect(orAsInstrument(take)).toHaveLength(1)
    expect(orAsInstrument({ ...take, tempo: loop.tempo })).toEqual([])
  })

  it('is described as none where it is a voice, or over before one could play several', async () => {
    const take = await known('reed pipe, by the window')
    const family = { ...take.family, value: 'voice' as const }
    expect(orAsInstrument({ ...take, family })).toEqual([])
    expect(orAsInstrument({ ...take, heard: { ...take.heard, seconds: 2 } })).toEqual([])
  })

  it('is read as none where that is not sure, where two notes are all, or where a beat is known', async () => {
    const take = await known('reed pipe, by the window')
    const row = Array.from({ length: 4 }, (_, i) => ({ atSec: i * 2, endSec: i * 2 + 1 }))
    const playing = (count: number, sure: number): Playing => ({
      ...{ version: 1, kind: 'line', sure, key: null, chords: [], strokes: [] },
      notes: row.slice(0, count).map((its, i) => ({ ...its, note: 60 + i, levelDb: 0, sure })),
      phrases: row.slice(0, count).map(({ atSec, endSec }) => ({ fromSec: atSec, toSec: endSec })),
    })
    expect(apartSaid(take, playing(3, 0.6), false)).toContain('make_instrument')
    expect(apartSaid(take, playing(4, 0.59), false)).toBe('')
    expect(apartSaid(take, playing(2, 0.9), false)).toBe('')
    expect(apartSaid(take, playing(4, 0.9), true)).toBe('')
  })

  it.each(['hummed on the stairs', 'one long note', 'pipe line 120 bpm', 'old break 120 bpm'])(
    'is not what "%s" is read as',
    async (of) => {
      expect(await said(readNotes, { of })).not.toContain('make_instrument')
    },
  )

  it.each(['one long note', 'hand bell', 'pipe line 120 bpm', 'old break 120 bpm'])(
    'is not what "%s" is described as',
    async (of) => {
      expect(await said(describeSoundsTool, { sounds: [of] })).not.toContain('make_instrument')
    },
  )
})

describe('a take of single notes that a piece only lets run', () => {
  const TAKE = 'reed pipe, by the window'
  const LETS_RUN = 'A take of single notes just runs there: '
  const HELD = { hold: true }

  /** Three bars in which a recording is let run beside one held note. */
  const piece = (sound: string, its: JsonObject = {}): JsonObject => ({
    ...{ title: `With ${sound}`, tempo: 84, form: 'A' },
    parts: { reed: { sound }, keys: { sound: 'felt-piano' } },
    sections: { A: { bars: 3, play: { reed: { hold: true }, keys: 'A3:12' } } },
    ...its,
  })
  const checked = (its: JsonObject): Promise<string> => said(makeMusic, { ...its, check: true })

  it('is told with what comes of it and the call that gives a tune', async () => {
    const text = await checked({ piece: piece(TAKE) })
    // Its notes come after 0.3, 2.7, 5.1 and 7.5 s, and the piece lasts for 8.6.
    expect(text).toContain(
      `"reed" has no tune yet. ${LETS_RUN}its notes come where they came in the recording, and not by the beat of this piece (the first at beats 1.4, 4.8 and 4.2 of their bars), and the last is cut off, after 8.6 of its 10.1 s.\n   change: make_instrument with `,
    )
    expect(text).toContain(
      '\n   Then write the tune: give the part {"sound":"my reed pipe"} and notes in place of "hold".\n',
    )
    // It is numbered with its change, as a problem is, and nothing above it says that all is well.
    expect(text).toMatch(/^1\. "reed" has no tune yet\. /m)
    expect(text).toContain('It can be made, but a take of single notes in it plays no tune yet.')
    expect(callIn(text)).toEqual(callIn(await said(readNotes, { of: TAKE })))
  })

  it('is told once it is made, and with each version for as long as it is so', async () => {
    const made = await said(makeMusic, { piece: piece(TAKE, { title: 'Told again' }) })
    expect(made).toContain('told-again@1 is made.')
    expect(made.split(LETS_RUN)).toHaveLength(2)
    const numbered =
      /^Told again: (\d problems? and )?1 thing to put right\. .*\n(.*\n)*?\d\. "reed" has no tune yet/m
    expect(made).toMatch(numbered)
    expect(made).toContain('what is to be put right')

    // Whoever does another line of the answer first is not told that nothing is left.
    const from = 'told-again@1'
    const louder = { parts: { reed: { level: -3 }, keys: { level: -6 } }, tempo: 90 }
    const again = await said(makeMusic, { from, change: louder })
    expect(again).toContain('told-again@2 is made.')
    expect(again).toMatch(numbered)
    expect(await checked({ from })).toContain(LETS_RUN)
    const own = { sections: { A: { play: { reed: { notes: 'A3:2 C4:2 | E4:4' } } } } }
    const mended = { ...own, parts: { reed: { sound: 'flute' } } }
    expect(await checked({ from, change: mended })).not.toContain(LETS_RUN)

    // One of the two is as it was, and the other comes in.
    const also = { parts: { pipe: { sound: TAKE } }, sections: { A: { play: { pipe: HELD } } } }
    expect(await checked({ from, change: also })).toContain(
      `"reed" and "pipe" have no tune yet. ${LETS_RUN}`,
    )
  })

  it('is told of a part that came with the mending of a piece that was refused', async () => {
    const parts = { reed: { sound: TAKE }, keys: { sound: 'no such thing at all' } }
    const sent = { piece: piece(TAKE, { title: 'Refused first', parts }) }
    const { text, failed } = await callTool(makeMusic, sent, attic.host)
    expect(failed).toBe(true)
    expect(text).not.toContain(LETS_RUN)
    const change = { parts: { keys: { sound: 'felt-piano' } } }
    expect(await checked({ from: 'refused-first@draft', change })).toContain(LETS_RUN)
  })

  it('is told in one line of two parts, and by where they begin', async () => {
    const parts = { reed: { sound: TAKE }, pipe: { sound: TAKE }, keys: { sound: 'felt-piano' } }
    const sections = {
      A: { bars: 1, play: { keys: 'A3:4' } },
      B: { bars: 4, play: { reed: { hold: true }, pipe: { hold: true } } },
    }
    const text = await checked({ piece: piece(TAKE, { parts, sections, form: 'A B' }) })
    // Each of them twice, a bar later than without the first section, and none is cut off.
    expect(text).toContain(
      `"reed" and "pipe" have no tune yet. ${LETS_RUN}its notes come where they came in the recording, and not by the beat of this piece (the first at beats 1.4, 4.8 and 4.2 of their bars).\n`,
    )
    expect(text).toContain(': give each part {"sound":"my reed pipe"} and notes')
  })

  it('is told by where its notes come once it is played an octave higher, and so twice as fast', async () => {
    const at = (bars: number): JsonObject => ({
      sections: { A: { bars, play: { reed: { hold: 'A4' }, keys: 'A3:4' } } },
    })
    // Its notes come after 0.15, 1.35, 2.55 and 3.75 s.
    expect(await checked({ piece: piece(TAKE, at(3)) })).toContain(
      '(the first at beats 1.2, 2.9 and 4.6 of their bars).\n',
    )
    expect(await checked({ piece: piece(TAKE, at(1)) })).toContain(
      'the last 2 are cut off, after 5.7 of its 10.1 s',
    )
  })

  it('is told with no count of what is cut off where it is too long to be read whole', async () => {
    expect(await checked({ piece: piece('pipe for over a minute') })).toContain(
      '(the first at beats 1.4 and 4.6 of their bars), and all after 8.6 of its 64.5 s is cut off.\n',
    )
  })

  it('is told by the first of its notes, whichever of the parts has them', async () => {
    const parts = { reed: { sound: TAKE }, pipe: { sound: TAKE }, keys: { sound: 'felt-piano' } }
    // The part that stands second begins, and the other comes in after a beat of three.
    const sections = {
      A: { bars: 1, meter: '1/4', play: { pipe: HELD } },
      B: { bars: 4, play: { reed: HELD, pipe: HELD, keys: 'A3:4' } },
    }
    expect(await checked({ piece: piece(TAKE, { parts, sections, form: 'A B' }) })).toContain(
      '(the first at beats 1.4, 3.8 and 4.8 of their bars)',
    )
  })

  it('is told by the one place in the bar that all of its notes come at', async () => {
    // One every 2.4 s, which is a bar, and the first of them half a beat late.
    const sections = { A: { bars: 5, play: { reed: { hold: true }, keys: 'A3:4' } } }
    expect(await checked({ piece: piece(TAKE, { tempo: 100, sections }) })).toContain(
      'not by the beat of this piece (the first at beat 1.5 of their bars).\n',
    )
  })

  it('is told by what is so of it: of one that is by the beat only that its end is lost', async () => {
    const at = (bars: number): JsonObject => ({
      ...{ tempo: 100, title: `By the beat, ${bars}` },
      sections: { A: { bars, play: { reed: { hold: true }, keys: 'A3:4' } } },
    })
    const sound = 'pipe from the first beat'
    expect(await checked({ piece: piece(sound, at(3)) })).toContain(
      `${LETS_RUN}the last is cut off, after 7.2 of its 10.1 s.\n`,
    )
    expect(await checked({ piece: piece(sound, at(2)) })).toContain(
      `${LETS_RUN}the last 2 are cut off, after 4.8 of its 10.1 s.\n`,
    )
    expect(await checked({ piece: piece(sound, at(4)) })).not.toContain(LETS_RUN)
    // A little slower, half of its notes are an eighth of a beat late and more.
    expect(await checked({ piece: piece(sound, { ...at(4), tempo: 97 }) })).toContain(
      'not by the beat of this piece',
    )
    // One note of it is a tone that rings.
    expect(await checked({ piece: piece(sound, at(1)) })).not.toContain(LETS_RUN)
  })

  it('leaves it to the report that a part comes by no beat, but where it says so itself', async () => {
    const { host } = attic
    const offBeat = async (sound: string, its?: JsonObject) => {
      const { piece: made } = await checkPiece(piece(sound, its), { finder: soundFinder(host) })
      if (!made) throw new Error(`No piece with ${sound}`)
      return onlyLetRun(await readPiece(made), host.library).map((run) => run.offBeat)
    }
    expect(await offBeat(TAKE)).toEqual([['reed']])
    // By the beat, and only the last of its notes is cut off.
    const sections = { A: { bars: 3, play: { reed: { hold: true }, keys: 'A3:4' } } }
    expect(await offBeat('pipe from the first beat', { tempo: 100, sections })).toEqual([undefined])
  })

  /** The take cut into stretches, one for each section of a bar or more, at a tempo where a bar is 2.5 s. */
  const cutInto = (stretches: readonly string[], bars = 2): JsonObject => ({
    tempo: 96,
    form: stretches.map((_, i) => 'ABCD'[i]).join(' '),
    sections: Object.fromEntries(
      stretches.map((cut, i) => ['ABCD'[i], { bars, play: { reed: { cut }, keys: 'A3:4' } }]),
    ),
  })

  it('is told of one that is cut into stretches with several of its notes, with what is lost of it', async () => {
    // Its notes begin after 0.3, 2.7, 5.1 and 7.5 s and last for 1.6. This goes to 4 s and on from 7 s.
    const text = await checked({ piece: piece(TAKE, cutInto(['0s-4s'])) })
    expect(text).toContain(
      `1. "reed" has no tune yet. ${LETS_RUN}its notes come where they came in the recording, and not by the beat of this piece (the first at beats 1.5 and 1.3 of their bars), and 1 of them is cut off where a stretch ends, and 2 of its 4 are in no stretch.\n   change: make_instrument with {`,
    )
    expect(text).toContain(' and notes in place of "cut".\n')
  })

  it('is not told of one that is cut a hair past where its next note begins, or with only the notes that are wanted', async () => {
    // Of the next note there is so little in each of them that nobody hears it.
    const past = ['5.1s-7.59s', '0.3s-2.79s', '7.5s-9.9s', '2.7s-5.19s']
    const hair = { ...cutInto(past), tempo: 84 }
    expect(await checked({ piece: piece(TAKE, hair) })).not.toContain(LETS_RUN)
    // Two notes, 2.4 s apart, are a bar apart here. Whoever chose them left the other two out.
    const two = { ...cutInto(['0.3s-4.4s']), tempo: 100 }
    expect(await checked({ piece: piece(TAKE, two) })).not.toContain(LETS_RUN)
  })

  it('is told of stretches that go on where the one before ends, as of one that is held', async () => {
    const whole = ['0s-2.5s', '2.5s-5s', '5s-7.5s', '7.5s-10s']
    const text = await checked({ piece: piece(TAKE, cutInto(whole, 1)) })
    expect(text).toContain('(the first at beats 1.5, 1.3 and 1.2 of their bars).\n')
    const inARow = whole.map((stretch) => `${stretch}:4`).join(' | ')
    expect(await checked({ piece: piece(TAKE, cutInto([inARow], 4)) })).toContain(
      '(the first at beats 1.5, 1.3 and 1.2 of their bars).\n',
    )
    // In another order each of them has one note, which stands where the piece wants it.
    const [a, b, c, d] = whole
    expect(await checked({ piece: piece(TAKE, cutInto([a, c, b, d], 1)) })).not.toContain(LETS_RUN)
  })

  it.each([
    [
      'go on a hair before the next begins',
      ['1.7s-4.18s', '4.18s-6.66s', '6.66s-9.14s'],
      '2.6, 2.5',
    ],
    ['come in another order', ['4s-6.5s', '1.9s-4.4s', '6.5s-9s'], '2.8, 2.3'],
  ])(
    'is told of stretches of one note each that begin long before it does, where they %s',
    async (_, stretches, beats) => {
      const text = await checked({ piece: piece(TAKE, cutInto(stretches, 1)) })
      expect(text).toContain(`1. "reed" has no tune yet. ${LETS_RUN}its notes come where they came`)
      expect(text).toContain(`(the first at beats ${beats} and `)
    },
  )

  const ONE_BY_ONE =
    'It plays the notes of a take one by one, in the order in which they were recorded.'

  it('is told of one that is cut into its single notes in the order in which they were recorded', async () => {
    const its = piece(TAKE, cutInto(['0.3s-1.9s', '2.7s-4.3s', '5.1s-6.7s']))
    const text = await checked({ piece: its })
    expect(text).toContain(`1. "reed" has no tune yet. ${ONE_BY_ONE}\n   change: `)
    expect(text).toContain(
      '\n   Then write the tune: give the part {"sound":"my reed pipe"} and notes in place of "cut".\n',
    )
    // The strokes that are heard inside of long notes are no notes that come late.
    const { piece: made } = await checkPiece(its, { finder: soundFinder(attic.host) })
    if (!made) throw new Error('No piece in single notes')
    const told = onlyLetRun(await readPiece(made), attic.host.library)
    expect(told.map((run) => run.offBeat)).toEqual([['reed']])
  })

  it('is told of the same where these come again in rounds', async () => {
    const inARow = ['0.3s-1.9s:4', '2.7s-4.3s:4', '2.7s-4.3s:4', '5.1s-6.7s:4'].join(' | ')
    expect(await checked({ piece: piece(TAKE, cutInto([inARow], 8)) })).toContain(ONE_BY_ONE)
  })

  /** A stretch in each bar, by where they begin. */
  const inBars = (begins: readonly number[]): JsonObject =>
    cutInto(
      [begins.map((from) => `${from}s-${(from + 1.6).toFixed(1)}s:4`).join(' | ')],
      begins.length,
    )

  it('is told of the same where only the last of them goes back', async () => {
    const its = inBars([0.3, 8.3, 16.3, 24.3, 24.3, 32.3, 40.3, 24.3])
    expect(await checked({ piece: piece('pipe for over a minute', its) })).toContain(ONE_BY_ONE)
  })

  it.each([
    ['turns back on its way', [0.3, 2.7, 5.1, 2.7, 5.1, 7.5]],
    ['climbs in steps', [0.3, 2.7, 5.1, 2.7, 5.1, 7.5, 5.1, 7.5]],
    ['ends a step under its highest note', [0.3, 2.7, 5.1, 7.5, 5.1]],
  ])('is not what a tune of single notes that %s is', async (_, begins) => {
    expect(await checked({ piece: piece(TAKE, inBars(begins)) })).not.toContain('has no tune yet')
  })

  it('is told in one line of two parts that take turns at it', async () => {
    const parts = { reed: { sound: TAKE }, pipe: { sound: TAKE }, keys: { sound: 'felt-piano' } }
    const turns = [
      ['reed', '0.3s-1.9s'],
      ['pipe', '2.7s-4.3s'],
      ['reed', '5.1s-6.7s'],
    ]
    const sections = Object.fromEntries(
      turns.map(([part, cut], i) => ['ABC'[i], { bars: 2, play: { [part]: { cut } } }]),
    )
    expect(await checked({ piece: piece(TAKE, { parts, sections, form: 'A B C' }) })).toContain(
      '"reed" and "pipe" have no tune yet. They play the notes of a take one by one, in the order in which they were recorded.',
    )
  })

  it.each([
    ['one note in each, in an order of its own', ['5.1s-6.7s', '0.3s-1.9s', '2.7s-4.3s']],
    ['two of its notes', ['0.3s-1.9s', '2.7s-4.3s']],
    ['the same two, again and again', ['0.3s-1.9s', '2.7s-4.3s', '0.3s-1.9s', '2.7s-4.3s']],
    ['one with no note in it', ['0.3s-1.9s', '2.7s-4.3s', '4.4s-5s', '5.1s-6.7s']],
    ['a stretch that is played backwards', ['9s-0s']],
  ])('is not what a cut with %s is', async (_, stretches) => {
    const text = await checked({ piece: piece(TAKE, cutInto(stretches, 4)) })
    expect(text).not.toContain('has no tune yet')
  })

  it.each([
    'hummed on the stairs',
    'slow song on the stairs',
    'one pipe five times',
    'call over the water',
    'one long note',
    'hand bell',
    'pipe line 120 bpm',
    'old break 120 bpm',
  ])('is not what "%s" is', async (sound) => {
    const tempo = sound.endsWith('120 bpm') ? 120 : 84
    expect(await checked({ piece: piece(sound, { tempo }) })).not.toContain(LETS_RUN)
  })

  it('is not what goes by a beat is, though it does not go round', async () => {
    const sound = 'pipe line 120 bpm'
    expect(await said(labelSound, { sound, loop: false })).toContain(sound)
    expect(await checked({ piece: piece(sound) })).not.toContain(LETS_RUN)
  })

  it('is not what goes round is, though it goes by no beat', async () => {
    const sound = 'pipe that goes round'
    expect(await checked({ piece: piece(sound) })).toContain(LETS_RUN)
    expect(await said(labelSound, { sound, loop: true })).toContain(sound)
    expect(await checked({ piece: piece(sound) })).not.toContain(LETS_RUN)
  })
})
