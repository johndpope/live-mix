// The tool that reads what a sound plays: a piece that was made, a sound of
// the library or a file. What they play is made here, so what should be read
// in them is known.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import {
  dying,
  harmonics,
  hertz,
  laid,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { type Sheet } from '../sheet'
import { notesIn, readMidi } from '../sheet/__tests__/support'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { memoryWorks } from '../tools/memory-works'
import { readNotes } from '../tools/read-notes'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type Works } from '../tools/works'
import { cymbalOf } from './cymbal-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const alone = (...channels: Float32Array[]): PlanarAudio => ({ channels, sampleRate: RATE })
/** Notes one after the other, each half a second long. */
const line = (...notes: number[]): PlanarAudio =>
  alone(
    laid(
      notes.length / 2,
      notes.map((note, i) => [
        i / 2,
        shaped(tone(0.49, hertz(note), harmonics(1, 6)), dying(3)),
        0.3,
      ]),
    ),
  )
/** A bar struck once, whose tones are these many semitones over C5. */
const bar = (...over: number[]): PlanarAudio =>
  alone(
    shaped(
      over.reduce(
        (sum, by, i) => {
          const its = tone(3, hertz(72 + by), [[1, 0.3 / (i + 1)]])
          return sum.map((value, at) => value + its[at])
        },
        new Float32Array(3 * RATE),
      ),
      dying(4),
    ),
  )

/** The MIDI files that were kept, by what they are of. */
let kept: Map<string, Uint8Array>
let host: ToolHost

const works = (): Works => ({
  ...memoryWorks(),
  keepNotes: (of, midi) => {
    kept.set(of, midi)
    return Promise.resolve(`/out/${of}.mid`)
  },
})

beforeEach(() => {
  kept = new Map()
  host = hostOf({ works: works() })
})

const call = (args: JsonObject): Promise<ToolAnswer> => callTool(readNotes, args, host)

async function refusal(args: JsonObject): Promise<string> {
  const { text, failed } = await call(args)
  expect(failed, text).toBe(true)
  return text
}

/** The beat and the key of every note in a track of a file that was kept, to a sixteenth. */
function notesOf(of: string, track = 1): number[][] {
  const { tracks, division } = readMidi(kept.get(of) ?? new Uint8Array())
  return notesIn(tracks[track]).map(([from, , key]) => [Math.round((from / division) * 4) / 4, key])
}

const PIECE: JsonObject = {
  ...{ title: 'Short', tempo: 240, key: 'D minor' },
  parts: { keys: { sound: 'felt-piano' }, low: { sound: 'sub-bass' } },
  sections: {
    A: { bars: 1, play: { keys: 'D4:2 [F4 A4]:2', low: 'D2:4' } },
    B: { bars: 1, play: { keys: 'E4:4' } },
  },
  form: 'A B',
}

describe('the notes of a cymbal', () => {
  it('are none, and one sentence says so', async () => {
    const [ride, unnamed] = [cymbalOf(), cymbalOf({ seed: 2 })]
    const files = [filed('Drums/Ride 3.wav', ride), filed('Drums/Take 14.wav', unnamed)]
    host = { ...host, library: libraryOf({ '/music': files }) }
    const known = await call({ of: 'ride 3' })
    expect(known.text).toContain('It is a cymbal and has no note.')
    const heard = await call({ of: 'take 14' })
    expect(heard.text).toContain(
      'It rings on many lines at once, as a cymbal does, and has no note.',
    )
    for (const { text, data } of [known, heard]) {
      const { sheet } = data as unknown as { sheet: Sheet }
      expect(sheet.parts[0]).toMatchObject({ notes: [], chords: [] })
      expect(text).not.toMatch(/[A-G]#?\d/)
      // It is sure, and not as unsure as whoever read it was that there is nothing.
      expect(text).not.toContain('percent sure')
    }
  })
})

describe('the notes of a recording', () => {
  it('are told in bars where it goes by beats, and kept as a file of its tempo', async () => {
    const loop = filed('Loops/Cello Loop 120bpm.wav', line(57, 60, 64, 60, 57, 60, 64, 59))
    host = { ...host, library: libraryOf({ '/music': [loop] }) }
    const { text, data } = await call({ of: 'cello loop 120bpm' })
    expect(text.split('\n').slice(0, 2)).toEqual([
      `This is ${loop.found.id} ("Cello Loop 120bpm"), a sound of the library.`,
      'midi: /out/Cello Loop 120bpm.mid',
    ])
    expect(text).toContain('A3:1 C4:1 E4:1 C4:1 | A3:1 C4:1 E4:1 B3:1')
    expect(notesOf('Cello Loop 120bpm')).toEqual(
      [57, 60, 64, 60, 57, 60, 64, 59].map((key, i) => [i, key]),
    )
    const { tracks } = readMidi(kept.get('Cello Loop 120bpm') ?? new Uint8Array())
    // 500,000 microseconds for a beat are 120 beats a minute.
    expect(tracks[0].find(({ kind }) => kind === 0x51)?.bytes).toEqual([0x07, 0xa1, 0x20])
    const its = data as unknown as { name: string; files: JsonObject; sheet: Sheet }
    expect(its.name).toBe(loop.found.id)
    expect(its.files).toEqual({ midi: '/out/Cello Loop 120bpm.mid' })
    expect(its.sheet.parts[0].notes.map(({ note }) => Math.round(note))).toEqual([
      ...[57, 60, 64, 60, 57, 60, 64, 59],
    ])
  })

  it('are told chord by chord where several sound at once, each with its notes', async () => {
    // A bar of C major and one of G. Of each the lowest and the highest are read, and not the third.
    const chords = [
      [48, 64, 67],
      [43, 59, 62],
    ]
    const sound = laid(
      4,
      chords.flatMap((notes, i) =>
        notes.map((note) => [
          2 * i,
          shaped(tone(1.98, hertz(note), harmonics(1, 6)), dying(6)),
          0.2,
        ]),
      ),
    )
    const loop = filed('Loops/Keys Loop 120bpm.wav', alone(sound))
    host = { ...host, library: libraryOf({ '/music': [loop] }) }
    const { text } = await call({ of: 'keys loop 120bpm' })
    expect(text).toContain('chords: C | G')
    expect(text).toContain('Its chords from the lowest note up: C [C3 E4 G4] and G [G2 B3 D4].')
    const keys = notesOf('Keys Loop 120bpm').sort(([a, b], [c, d]) => a - c || b - d)
    expect(keys).toEqual(chords.flatMap((notes, i) => notes.map((note) => [4 * i, note])))
  })

  it('are told by the second where no beat is known, with what a beat of the file is', async () => {
    // Two notes and a wait after each, none of them as long as another.
    const file = alone(
      laid(5.3, [
        [0.2, shaped(tone(1.7, hertz(57), harmonics(1, 6)), dying(2)), 0.3],
        [2.33, shaped(tone(2.6, hertz(64), harmonics(1, 6)), dying(2)), 0.3],
      ]),
    )
    host = {
      ...host,
      hearFile: (place) => Promise.resolve(filed(place, file).found),
      openFile: () => Promise.resolve(file),
    }
    const { text } = await call({ of: '~/Music/hum.wav' })
    expect(text).toMatch(/^This is ~\/Music\/hum\.wav \("hum"\), a file\.\nmidi: \/out\/hum\.mid\n/)
    expect(text).toContain('No beat is known of it, so a beat of the MIDI file is a second.')
    // 0.2 s and 2.33 s, to a quarter of a second.
    expect(notesOf('hum')).toEqual([
      ...[
        [0.25, 57],
        [2.25, 64],
      ],
    ])
  })

  it('are said to be others than its key where it is struck and sounds something else', async () => {
    // It is called a C5, and what rings is an E4 and the tones over it.
    const bell = filed('Bells/Bell C5.wav', bar(-8, 4, 11))
    host = { ...host, library: libraryOf({ '/music': [bell] }) }
    const { text } = await call({ of: 'bell c5' })
    expect(text).toContain('Its key C5 sounds E4, 8 semitones under its own.')
  })

  it('are all told of one stroke that sounds two, with how late its own comes and what one speaker has of it', async () => {
    const [own, under] = [62, 54].map((note) =>
      shaped(tone(2, hertz(note), harmonics(1, 6)), dying(1.5)),
    )
    // The D comes 80 ms after the F sharp, and on the right it is turned over.
    const [left, right] = [0.3, -0.3].map((gain) =>
      laid(2.2, [
        [0, under, 0.3],
        [0.08, own, gain],
      ]),
    )
    const reed = filed('Reeds/Reed D4.wav', alone(left, right))
    host = { ...host, library: libraryOf({ '/music': [reed] }) }
    const { text, data } = await call({ of: 'reed d4' })
    // It is as strong as the D, and the ear hears what is lower as softer.
    expect(text).toMatch(
      /Its key D4 sounds 2 notes at once: its own \((70|80|90) ms late\) and F#3 \(8 semitones under it, [2-5] dB softer\)\./,
    )
    // They fall by 20 dB in half a second, and no chord of two notes has a name.
    expect(text).toMatch(/^One stroke, heard for 0\.[5-7] s, \d+ percent sure\.$/m)
    expect(text).not.toContain('0 chords')
    expect(text).toContain('On one speaker, where left and right are added, its key D4 is gone.')
    expect(notesOf('Reed D4')).toEqual([
      ...[
        [0, 54],
        [0, 62],
      ],
    ])
    const { sheet } = data as unknown as { sheet: Sheet }
    expect(sheet.parts[0].struck).toMatchObject([{ key: 62, tones: [{}, { late: 0 }] }])
  })

  it('are told to be its own alone where that is so, and to be several strokes where they are', async () => {
    const pluck = (note: number): Float32Array =>
      shaped(tone(1.2, hertz(note), harmonics(1, 6)), dying(3))
    const one = filed('Plucks/Pluck D4.wav', alone(laid(1.4, [[0, pluck(62), 0.4]])))
    const five = filed(
      'Plucks/Lick D4.wav',
      alone(
        laid(
          2.4,
          [62, 65, 69, 65, 62].map((note, i) => [0.25 * i, pluck(note), 0.3]),
        ),
      ),
    )
    host = { ...host, library: libraryOf({ '/music': [one, five] }) }
    expect((await call({ of: 'pluck d4' })).text).toContain(
      'Its key D4 sounds its own note alone, struck once.',
    )
    expect((await call({ of: 'lick d4' })).text).toContain(
      'Its key D4 plays at least 5 strokes each time it is struck.',
    )
  })

  it('have no file where there are none, and none where nothing is written', async () => {
    const silent = filed('Rooms/Room.wav', alone(new Float32Array(2 * RATE)))
    host = { ...host, library: libraryOf({ '/music': [silent] }) }
    const { text } = await call({ of: 'room' })
    expect(text).toContain('It is silent.')
    expect(text).not.toContain('midi')
    expect(kept.size).toBe(0)

    const loop = filed('Loops/Cello Loop 120bpm.wav', line(57, 60, 64, 60, 57, 60, 64, 60))
    host = hostOf({ library: libraryOf({ '/music': [loop] }) })
    const { text: told, data } = await call({ of: 'cello loop 120bpm' })
    expect(told).toContain('A3:1 C4:1')
    expect(told).not.toMatch(/midi/i)
    expect(data).not.toHaveProperty('files')
  })

  it('are those of one variation of a sound that was made', async () => {
    const report = { whole: { seconds: 2 } } as never
    await host.works.keep({ kind: 'sound', title: 'Chime', document: { title: 'Chime' }, report }, [
      line(57, 57, 57, 57),
      line(64, 64, 64, 64),
    ])
    const { text } = await call({ of: 'chime@1-2' })
    expect(text).toMatch(/^This is chime@1-2 \("Chime"\), a sound that was made here\./)
    expect(notesOf('chime@1-2').map(([, key]) => key)).toContain(64)
    expect(notesOf('chime@1-2').map(([, key]) => key)).not.toContain(57)
  })
})

describe('the notes of a piece', () => {
  it('are told part under part, with the file that lies beside its sound', async () => {
    await callTool(makeMusic, { piece: PIECE }, host)
    const { text, data } = await call({ of: 'short' })
    expect(text).toMatch(
      /^This is short@1 \("Short"\), a piece that was made here\.\nmidi: \/out\/short@1\.mid\n/,
    )
    expect(text).toContain('A, bar 1\nkeys: D4:2 [F4 A4]:2\nlow: D2:4')
    expect(notesOf('short@1')).toEqual([
      ...[
        [0, 62],
        [2, 65],
        [2, 69],
        [4, 64],
      ],
    ])
    const { sheet } = data as unknown as { sheet: Sheet }
    expect(sheet.parts.map(({ name }) => name)).toEqual(['keys', 'low'])

    // One that has its file is told where that is, and gets no second one.
    kept.clear()
    const files = { audio: ['/made/1.wav'], midi: '/made/1.mid', document: '/made/1.json' }
    const { works: its } = host
    const open: Works['open'] = async (name) => {
      const found = await its.open(name)
      return 'work' in found ? { work: { ...found.work, files } } : found
    }
    host = { ...host, works: { ...its, open } }
    expect((await call({ of: 'short@1' })).text).toContain('\nmidi: /made/1.mid\n')
    expect(kept.size).toBe(0)
  })

  it('are told of one part or one section by its name', async () => {
    await callTool(makeMusic, { piece: PIECE }, host)
    const part = (await call({ of: 'short', part: 'low' })).text
    expect(part).toContain('low: D2:4')
    expect(part).not.toContain('keys')
    const section = (await call({ of: 'short', section: 'B' })).text
    expect(section).toContain('B, bar 2\nkeys: E4:4')
    expect(section).not.toContain('A, bar 1')
    expect(await refusal({ of: 'short', part: 'kyes' })).toBe(
      'short@1 has no part "kyes". Nearest: keys.',
    )
    expect(await refusal({ of: 'short', section: '7' })).toBe(
      'short@1 has no section "7". It has A and B.',
    )
  })

  it('are not told where what it plays is gone', async () => {
    const loop = filed('Loops/Cello Loop 120bpm.wav', line(57, 60, 64, 60, 57, 60, 64, 60))
    const library = libraryOf({ '/music': [loop] })
    host = { ...host, library }
    const parts = { cello: { sound: 'cello loop 120bpm' } }
    const sections = { A: { bars: 2, play: { cello: { hold: true } } } }
    await callTool(makeMusic, { piece: { title: 'Bowed', tempo: 120, parts, sections } }, host)
    expect((await call({ of: 'bowed' })).text).toContain('cello: A3:1 C4:1 E4:1 C4:1')
    await library.forget('/music')
    expect(await refusal({ of: 'bowed' })).toMatch(
      /^What bowed@1 plays cannot be read, since something in it is not as it was:\n- parts\.cello/,
    )
  })
})

describe('what is said of the tool', () => {
  it('names the page that has the notation it answers in', () => {
    expect(readNotes.description).toContain(
      'in the notation of a piece, which music_guide explains',
    )
  })
})

describe('a name', () => {
  it('that leads to nothing with a sound is answered with why', async () => {
    expect(await refusal({ of: 'nowhere' })).toContain('There is nothing named "nowhere"')
    expect(await refusal({ of: 'felt-piano' })).toContain(
      '"felt-piano" is an instrument, and has no sound of its own until it is played.',
    )
    const loop = filed('Loops/Cello Loop 120bpm.wav', line(57, 60, 64, 60, 57, 60, 64, 60))
    host = { ...host, library: libraryOf({ '/music': [loop] }) }
    expect(await refusal({ of: 'cello loop 120bpm', part: 'cello' })).toBe(
      `"part" and "section" are of a piece, and ${loop.found.id} is a sound of the library.`,
    )
  })
})
