// A bank baked into the folder that a game ships: a file for every sound, and
// the bank that names them. What is held here is what a game finds there, what
// a second bake leaves alone, and what no bake ever writes over.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type BankFile, type GameBank, readBank, type SoundSource } from '../../game'
import { bake as bakeInto } from '../game/bake'
import { bankOf } from '../game/baked'
import { type GameFolder } from '../game/games'
import { BakeRecord, type KeptThing } from '../game/record'
import { thingsOf } from '../game/things'
import { type Jobs } from '../jobs'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { type ToolHost } from '../tools/host'
import { callTool } from '../tools/tool'
import {
  heldGames,
  type HeldGames,
  KNOCK,
  soundIn,
  toneOf,
  UNPACKED,
  watched,
  withFiles,
} from './game-support'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const around = (seconds: number): JsonObject => ({ ...KNOCK, loop: true, seconds })

/** A bank with one of everything, each as short as can be. */
const HARBOUR: JsonObject = {
  title: 'Harbour',
  dials: { danger: 0 },
  sounds: {
    'Old door': { sound: KNOCK, level: -6 },
    step: { sound: { ...KNOCK, variations: 2 } },
    motor: { sound: around(0.3), held: true },
  },
  music: {
    village: {
      piece: {
        ...{ feel: STRICT, tempo: 240, form: 'a b a', loop: true },
        parts: { thud: './thud.wav', bell: './bell.wav' },
        sections: {
          a: { bars: 1, play: { thud: 'x...x...x...x...', bell: 'A4:4' } },
          b: { bars: 1, play: { thud: 'x...............' } },
        },
      },
      layers: { tune: { parts: ['bell'], when: { danger: 0.5 } } },
    },
  },
  stings: { won: { sound: { ...KNOCK, seed: 5 } } },
  ambience: { night: { beds: { wind: { sound: around(0.4) } } } },
  lines: { welcome: { file: './welcome.wav', who: 'Ada', text: 'Welcome.' } },
}

const FILES = withFiles({
  './thud.wav': toneOf(0.1, 0.5),
  './bell.wav': toneOf(0.4, 0.2),
  './welcome.wav': toneOf(0.5, 0.1),
})

/** A host with folders of its own, and all that a test looks at. */
function baking(over: Partial<ToolHost> = {}, held: HeldGames = heldGames(UNPACKED)) {
  const { workers, jobs } = watched()
  const host = hostOf({ workers, games: held.games, ...FILES, ...over })
  const bake = async (bank: JsonObject = HARBOUR, more: JsonObject = {}) => {
    const { text, data, failed } = await callTool(bakeGameAudio, { bank, ...more }, host)
    return { text, data, failed }
  }
  /** Bakes what nothing is wrong with, and says what was written for it. */
  const baked = async (bank?: JsonObject, more?: JsonObject): Promise<string[]> => {
    held.written.length = 0
    jobs.length = 0
    const { text, failed } = await bake(bank, more)
    if (failed) throw new Error(text)
    return [...new Set(held.written)].sort()
  }
  return { ...held, host, jobs, bake, baked }
}

/** The same folders, and a host that can make no music. */
function withoutMusic(held: HeldGames) {
  const { workers } = watched()
  return baking(
    {
      workers: {
        ...workers,
        run: (name, input, run) =>
          name === 'stretch'
            ? (Promise.reject(new Error('It was ended.')) as ReturnType<Jobs[typeof name]>)
            : workers.run(name, input, run),
      },
    },
    held,
  )
}

/** The same folders, with `before` called for every file ahead of its writing. */
function writing(
  { games }: HeldGames,
  before: (file: string) => Promise<void> | void,
): HeldGames['games'] {
  const folder: typeof games.folder = (name) => {
    const its = games.folder(name)
    const write: typeof its.write = async (file, content) => {
      await before(file)
      await its.write(file, content)
    }
    return { ...its, write }
  }
  return { ...games, folder }
}

/** The bank in a folder, as a game reads it. */
function shipped({ files }: Pick<HeldGames, 'files'>, name = 'harbour'): GameBank {
  const { value, issues } = readBank(JSON.parse(String(files.get(`${name}/bank.json`))))
  expect(issues).toEqual([])
  if (!value) throw new Error('there is no bank')
  return value
}

/** Every file that a bank names. */
function filesOf({ sounds, music, stings, ambience, lines }: GameBank): BankFile[] {
  const beds = Object.values(ambience ?? {}).map((its) => its.beds)
  const all: (Readonly<Record<string, Pick<SoundSource, 'files'>>> | undefined)[] = [
    ...[sounds, stings, lines],
    ...beds,
  ]
  const phrases = Object.values(music ?? {}).flatMap((its) => its.phrases ?? [])
  return [
    ...all.flatMap((each) => Object.values(each ?? {})).flatMap(({ files = [] }) => files),
    ...phrases.flatMap(({ files = {} }) => Object.values(files)),
  ]
}

const changed = (bank: JsonObject, sounds: JsonObject): JsonObject => ({
  ...bank,
  sounds: { ...(bank.sounds as JsonObject), ...sounds },
})

describe('the folder of a game', () => {
  it('has a file for every sound, and a bank that names them and nothing they were made from', async () => {
    const { files, baked } = baking()
    await baked()
    const bank = shipped({ files })
    expect(filesOf(bank)).toHaveLength(12)
    for (const { url, start, frames, sampleRate } of filesOf(bank)) {
      const { channels, sampleRate: rate } = soundIn(files.get(`harbour/${url}`))
      expect(rate).toBe(sampleRate)
      expect(start + frames).toBeLessThanOrEqual(channels[0].length)
    }
    const text = String(files.get('harbour/bank.json'))
    for (const word of ['"sound"', '"piece"', '"parts"', 'struck', 'x...x', './welcome.wav']) {
      expect(text).not.toContain(word)
    }
    expect(bank.sounds?.['Old door']).toMatchObject({ level: -6, files: [{ start: 0 }] })
    expect(bank.sounds?.step.files).toHaveLength(2)
    expect(bank.lines?.welcome).toMatchObject({ who: 'Ada', text: 'Welcome.' })
    // What comes twice in the form is one file that is played twice.
    const [a, b, again] = bank.music?.village.phrases ?? []
    expect([a.section, b.section, again]).toEqual(['a', 'b', a])
    expect(bank.music?.village.layers).toEqual({ tune: { when: { danger: 0.5 } } })
  })

  it('calls its files by safe names, and nothing in a bank leads out of it', async () => {
    const { files, host, bake, baked } = baking()
    const sounds = {
      ...{ 'Old door': { sound: KNOCK }, 'old-door': { sound: KNOCK }, con: { sound: KNOCK } },
      ...{ [`Bells & whistles ${'or not '.repeat(4)}`.trim()]: { sound: KNOCK } },
    }
    await baked({ title: '../../Harbour', sounds })
    expect([...files.keys()].sort()).toEqual([
      ...['harbour/bake.json', 'harbour/bank.json', 'harbour/how-to-play.md'],
      'harbour/sounds/bells-whistles-or-not-or-not-or-not-or-not.wav',
      'harbour/sounds/con-sound.wav',
      ...['harbour/sounds/old-door-2.wav', 'harbour/sounds/old-door.wav'],
    ])

    files.clear()
    const outside = { '../../x': { sound: KNOCK } }
    expect((await bake({ title: 'Harbour', sounds: outside })).failed).toBe(true)
    expect([...files.keys()]).toEqual([])
    // One that was not read from JSON may have any name.
    const bank: GameBank = {
      ...{ format: 1, sounds: outside },
      ambience: { '..': { beds: { '/etc/wind': { sound: around(0.3) } } } },
    }
    const folder = heldGames(UNPACKED)
    const { things } = await thingsOf(bank, host)
    await bakeInto(folder.games.folder('harbour'), { bank, things }, host)
    expect([...folder.files.keys()].sort()).toEqual([
      ...['harbour/ambience/sound/etc-wind.webm', 'harbour/bake.json', 'harbour/bank.json'],
      'harbour/sounds/x.wav',
    ])
  })
})

describe('what lies in the folder of a game', () => {
  it('tells nobody who has the game what a file of the person is called, or where it is', async () => {
    const place = '~/Attic tapes/Old clock.wav'
    const { files, bake } = baking(withFiles({ [place]: toneOf(0.5, 0.2) }))
    const bank = { title: 'Harbour', sounds: { ticking: { sound: place, held: true } } }
    const lookOf = (text: string) => text.split('\n').find((line) => line.startsWith('- sounds.'))
    // Whoever asked for it is told what to write, with the place in it.
    const { text } = await bake(bank)
    expect(lookOf(text)).toContain(`"sound":${JSON.stringify(place)}`)
    for (const file of ['harbour/bake.json', 'harbour/bank.json']) {
      expect(String(files.get(file))).not.toMatch(/attic|clock/i)
    }
    // That is said again by a bake that has nothing to make.
    const { text: again, data } = await bake(bank)
    expect(data).toMatchObject({ made: [] })
    expect(lookOf(again)).toBe(lookOf(text))
  })
})

describe('the bank that a game ships', () => {
  it('has the music of a player that the game brings as it was written', async () => {
    const { files, baked } = baking()
    const music = { radio: { player: 'radio', level: -3 } }
    await baked({ title: 'Harbour', music })
    expect(shipped({ files }).music).toEqual(music)
  })

  it('has music as loud as a bank can have it, and it is told where that is not enough', () => {
    const music = { village: { piece: 'village', level: 20 } }
    const made = new Map([['music.village', { levelDb: 9, phrases: [] }]])
    const { bank, said } = bankOf({ format: 1, music }, made)
    expect(bank.music?.village.level).toBe(24)
    expect(said.get('music.village')).toMatch(/at 29 dB .* from -60 to 24\. It is at 24\.$/)
  })
})

/** The bank with a room in its village, and this in the piece. */
function played(bell: JsonObject, more: JsonObject = {}): JsonObject {
  const { village } = HARBOUR.music as Record<string, JsonObject>
  const piece = village.piece as JsonObject
  const parts = { thud: './thud.wav', bell: { sound: './bell.wav', send: { hall: -12 }, ...bell } }
  const its = { ...piece, parts, spaces: { hall: 'hall-reverb' }, ...more }
  return { ...HARBOUR, music: { village: { ...village, piece: its } } }
}

/** The same with this pedal in the second of its sections. */
function footed(pedal: JsonObject[string]): JsonObject {
  const { village } = HARBOUR.music as Record<string, JsonObject>
  const { a, b } = (village.piece as JsonObject).sections as Record<string, JsonObject>
  const its = { ...b, play: { bell: 'A4:1 r:3' }, pedal: { bell: pedal } }
  return played({}, { sections: { a, b: its } })
}

describe('a second bake', () => {
  it('makes nothing and writes nothing where nothing was changed', async () => {
    const { files, jobs, baked, bake } = baking()
    const first = await baked()
    expect(first).toHaveLength(13)
    const before = new Map(files)
    expect(await baked()).toEqual([])
    expect(jobs).toEqual([])
    expect(files).toEqual(before)
    const { data } = await bake()
    expect(data).toMatchObject({ made: [], stood: expect.arrayContaining(['sounds.step']) as [] })
  })

  it('makes the one sound whose recipe was changed', async () => {
    const { files, jobs, baked } = baking()
    await baked()
    const { music, lines } = shipped({ files })
    const bank = changed(HARBOUR, { 'Old door': { sound: { ...KNOCK, seed: 9 }, level: -6 } })
    expect(await baked(bank)).toEqual([
      ...['harbour/bake.json', 'harbour/bank.json', 'harbour/sounds/old-door.wav'],
    ])
    expect(jobs).toEqual(['sound', 'measure'])
    const after = shipped({ files })
    expect([after.music, after.lines]).toEqual([music, lines])
  })

  it.each<[string, JsonObject, JsonObject]>([
    ['the pedal of a section', footed('down'), footed([0, [1, 0]])],
    ['how much of a part a space has', played({}), played({ send: { hall: -3 } })],
    ['how far a part goes from soft to loud', played({}), played({ range: 20 })],
    [
      'where a move of the whole mix ends',
      played({}, { mix: { moves: { level: [-6, 0] } } }),
      played({}, { mix: { moves: { level: [-6, -3] } } }),
    ],
  ])('makes the music anew where %s is another, and nothing else', async (_, was, is) => {
    const { baked } = baking()
    await baked(was)
    const written = await baked(is)
    expect(written.slice(0, 2)).toEqual(['harbour/bake.json', 'harbour/bank.json'])
    const made = written.slice(2)
    expect(made).not.toEqual([])
    expect(made.filter((file) => !file.startsWith('harbour/music/village/'))).toEqual([])
    expect(await baked(is)).toEqual([])
  })

  it('has the bank alone to write where a level, a dial or a room is another', async () => {
    const { files, jobs, baked } = baking()
    await baked()
    const level = shipped({ files }).music?.village.level ?? 0
    const { village } = HARBOUR.music as Record<string, JsonObject>
    const bank = {
      ...changed(HARBOUR, { 'Old door': { sound: KNOCK, level: -9, gap: 1 } }),
      ...{ music: { village: { ...village, level: -3 } }, rooms: { hall: { space: 'hall' } } },
    }
    // A room is one more name that a game can say.
    expect(await baked(bank)).toEqual([
      ...['harbour/bake.json', 'harbour/bank.json', 'harbour/how-to-play.md'],
    ])
    expect(jobs).toEqual([])
    const after = shipped({ files })
    expect(after.sounds?.['Old door']).toMatchObject({ level: -9, gap: 1 })
    expect(after.music?.village.level).toBeCloseTo(level - 3, 2)
    expect(after.rooms).toEqual({ hall: { space: 'hall' } })
  })

  it('makes all of it again for another version of the makers or another format', async () => {
    const held = heldGames(UNPACKED)
    await baking({ liveMix: '1.0.0' }, held).baked()
    const next = baking({ liveMix: '1.0.1' }, held)
    expect(await next.baked()).toContain('harbour/sounds/step_2.wav')
    expect(await next.baked()).toEqual([])
    const written = await next.baked(HARBOUR, { format: 'mp3' })
    expect(written).toContain('harbour/lines/welcome.mp3')
    expect(shipped(held).lines?.welcome.files?.[0].url).toBe('lines/welcome.mp3')
  })

  it('makes again what is not there any more', async () => {
    const { files, baked } = baking()
    await baked()
    files.delete('harbour/sounds/step_2.wav')
    expect(await baked()).toEqual([
      ...['harbour/bake.json', 'harbour/sounds/step.wav', 'harbour/sounds/step_2.wav'],
    ])
  })

  it('makes again what was changed by hand in the record of the one before it', async () => {
    const { files, bake, baked } = baking()
    await baked()
    const before = new Map(files)
    const { things, ...rest } = JSON.parse(String(files.get('harbour/bake.json'))) as {
      things: Record<string, JsonObject>
    }
    const door = things['sounds.Old door']
    const moved = [{ ...(door.baked as { files: JsonObject[] }).files[0], start: 12 }]
    const changes = [
      ...[null, {}, { ...door, baked: null }, { ...door, sizes: null }, { ...door, said: null }],
      { ...door, baked: { files: moved } },
    ]
    for (const now of changes) {
      const record = { ...rest, things: { ...things, 'sounds.Old door': now } }
      files.set('harbour/bake.json', JSON.stringify(record))
      expect(await baked()).toEqual(['harbour/bake.json', 'harbour/sounds/old-door.wav'])
      expect(files).toEqual(before)
    }

    const none = JSON.stringify({ ...rest, things: null })
    files.set('harbour/bake.json', none)
    const { text, failed } = await bake()
    expect([failed, text]).toEqual([
      true,
      expect.stringContaining('"/games/harbour/bake.json" is no file') as string,
    ])
    expect(files).toEqual(new Map([...before, ['harbour/bake.json', none]]))
  })

  it('makes music again of which an earlier build of the same version kept too little', async () => {
    const { files, baked } = baking()
    await baked()
    const before = new Map(files)
    const { things, ...rest } = JSON.parse(String(files.get('harbour/bake.json'))) as {
      things: Record<string, JsonObject>
    }
    const { strength, ...village } = things['music.village']
    expect(strength).toBeDefined()
    const record = { ...rest, things: { ...things, 'music.village': village } }
    files.set('harbour/bake.json', JSON.stringify(record))
    const [first, ...others] = await baked()
    expect(first).toBe('harbour/bake.json')
    expect(others.length).toBeGreaterThan(0)
    expect(others.filter((file) => !file.startsWith('harbour/music/'))).toEqual([])
    expect(files).toEqual(before)
    expect(await baked()).toEqual([])
  })

  it('goes on from where the one before it was ended', async () => {
    const held = heldGames(UNPACKED)
    const { jobs, baked } = baking({}, held)
    const { text, failed } = await withoutMusic(held).bake()
    expect([failed, text]).toEqual([true, expect.stringContaining('music.village') as string])
    expect([...held.files.keys()]).not.toContain('harbour/bank.json')
    const left = [...held.files.keys()].filter((file) => file.startsWith('harbour/sounds/'))
    expect(left).toHaveLength(4)
    const written = await baked()
    expect(written).toContain('harbour/bank.json')
    expect(written.filter((file) => file.startsWith('harbour/sounds/'))).toEqual([])
    expect(jobs).not.toContain('sound')
  })

  it('gives a game the same after whichever write the one before it was ended', async () => {
    const held = heldGames(UNPACKED)
    /** What lay there after each write. */
    const moments: HeldGames['files'][] = []
    const folder: typeof held.games.folder = (name) => {
      const its = held.games.folder(name)
      const write: typeof its.write = async (file, content) => {
        await its.write(file, content)
        moments.push(new Map(held.files))
      }
      return { ...its, write }
    }
    const { baked } = baking({ games: { ...held.games, folder } }, held)
    const bank = {
      title: 'Harbour',
      sounds: { door: { sound: KNOCK }, step: { sound: { ...KNOCK, variations: 2 } } },
    }
    const next = changed(bank, { door: { sound: { ...KNOCK, seed: 9 } } })
    await baked(bank)
    await baked(next)
    /** All but what the bakes themselves go by. */
    const forGame = ({ files }: Pick<HeldGames, 'files'>) =>
      new Map([...files].filter(([file]) => file !== 'harbour/bake.json'))
    expect(moments.length).toBeGreaterThan(8)
    for (const there of moments) {
      const later = heldGames(UNPACKED)
      for (const [file, content] of there) later.files.set(file, content)
      await baking({}, later).baked(next)
      expect(forGame(later)).toEqual(forGame(held))
    }
  })

  it('writes down what it has made about once for each thing', async () => {
    const { written, baked } = baking()
    const sounds = Array.from({ length: 20 }, (_, seed) => [`knock ${seed}`, { ...KNOCK, seed }])
    const begun = performance.now()
    await baked({
      title: 'Harbour',
      sounds: Object.fromEntries(sounds.map(([name, sound]) => [name, { sound }])) as JsonObject,
    })
    // Where one takes long, it is written down by itself as well: once a second at most.
    const seconds = (performance.now() - begun) / 1000
    const times = written.filter((file) => file === 'harbour/bake.json').length
    expect(times).toBeLessThan(30 + seconds)
  })
})

describe('a second bake that is ended', () => {
  /** The knock with more after it, so that its file has more frames. */
  const LONGER: JsonObject = { ...KNOCK, seconds: 0.5 }
  const framesIn = ({ files }: HeldGames, url: string): number =>
    soundIn(files.get(`harbour/${url}`)).channels[0].length

  it('has had its bank follow what it wrote over by then, for where nobody leaves it in order', async () => {
    const bankWith = (sound: JsonObject): JsonObject => ({
      title: 'Harbour',
      sounds: { door: { sound }, step: { sound: { ...sound, variations: 2 } } },
    })
    const held = heldGames(UNPACKED)
    await baking({}, held).baked(bankWith(KNOCK))
    const asBefore = shipped(held)
    let open = (): void => undefined
    const gate = new Promise<void>((resolve) => (open = resolve))
    const games = writing(held, (file) => (file.includes('step') ? gate : undefined))
    const going = baking({ games }, held).bake(bankWith(LONGER))
    const goesWith = (): void => {
      for (const { url, frames } of filesOf(shipped(held))) {
        expect([url, frames]).toEqual([url, framesIn(held, url)])
      }
    }
    await vi.waitFor(() => expect(goesWith).toThrow(), { timeout: 20_000, interval: 5 })
    await vi.waitFor(goesWith, { timeout: 20_000 })
    expect(shipped(held)).not.toEqual(asBefore)
    open()
    expect(await going).toMatchObject({ failed: undefined })
    goesWith()
    expect(Object.keys(shipped(held).sounds ?? {})).toEqual(['door', 'step'])
    // What follows it knows the bank for its own, and has nothing to make.
    expect(await baking({}, held).baked(bankWith(LONGER))).toEqual([])
  })

  it('leaves a bank that goes with what lies there, whichever write it was ended at', async () => {
    const first = heldGames(UNPACKED)
    const bankWith = (sound: JsonObject): JsonObject => ({
      title: 'Harbour',
      sounds: { door: { sound }, step: { sound: { ...sound, variations: 2 } } },
    })
    await baking({}, first).baked(bankWith(KNOCK))
    let count = 0
    const without: string[] = []
    for (let isEnded = true; isEnded; count += 1) {
      const held = heldGames(UNPACKED)
      for (const [file, content] of first.files) held.files.set(file, content)
      let left = count
      let endedAt = ''
      const games = writing(held, (file) => {
        left -= 1
        if (left !== -1) return
        endedAt = file
        throw new Error('There is no room.')
      })
      isEnded = (await baking({ games }, held).bake(bankWith(LONGER))).failed === true
      const bank = shipped(held)
      for (const { url, frames } of filesOf(bank)) {
        expect([count, url, frames]).toEqual([count, url, framesIn(held, url)])
      }
      if (Object.keys(bank.sounds ?? {}).length < 2) without.push(endedAt)
    }
    expect(count).toBeGreaterThan(6)
    // The one of its two files is the new one there, and the other is not.
    expect(without).toEqual(['sounds/step_2.wav'])
  })

  it('leaves the music that it did not come to as it was', async () => {
    const held = heldGames(UNPACKED)
    const { baked } = baking({}, held)
    await baked()
    const { music } = shipped(held)
    const { village } = HARBOUR.music as Record<string, JsonObject>
    const bank = {
      ...changed(HARBOUR, { 'Old door': { sound: LONGER } }),
      music: { village: { ...village, layers: { bells: { parts: ['bell'] } } } },
    }
    expect((await withoutMusic(held).bake(bank)).failed).toBe(true)
    const left = shipped(held)
    expect(left.music).toEqual(music)
    const [door] = left.sounds?.['Old door'].files ?? []
    expect(door.frames).toBe(framesIn(held, door.url))
    const written = await baked(bank)
    expect(written).not.toContain('harbour/sounds/old-door.wav')
    expect(shipped(held).music?.village.layers).toEqual({ bells: {} })
  })

  it('leaves music that is played live with the notes that it had, as long as its pedal has them ring', async () => {
    const held = heldGames(UNPACKED)
    const { baked } = baking({}, held)
    const bankWith = (sound: JsonObject, tempo: number): JsonObject => ({
      ...{ title: 'Harbour', sounds: { door: { sound } } },
      music: {
        hymn: {
          live: true,
          piece: {
            ...{ feel: STRICT, tempo, form: 'a', loop: true },
            parts: { keys: { sound: 'felt-piano', pedal: 'bars' } },
            sections: { a: { bars: 1, play: { keys: 'C4:1 E4:1 r:2' } } },
          },
        },
      },
    })
    await baked(bankWith(KNOCK, 120))
    const { music } = shipped(held)
    // Half a second is struck, and a foot holds it until the bar is over.
    expect(music?.hymn.phrases?.[0].notes?.keys[0].seconds).toBeGreaterThan(1.5)
    expect((await withoutMusic(held).bake(bankWith(LONGER, 90))).failed).toBe(true)
    const left = shipped(held)
    expect(left.music).toEqual(music)
    expect(left.sounds?.door.files?.[0].frames).toBe(framesIn(held, 'sounds/door.wav'))
  })

  it('leaves the dials that this music goes by, though they are asked for no more', async () => {
    const held = heldGames(UNPACKED)
    const { baked } = baking({}, held)
    await baked()
    const { village } = HARBOUR.music as Record<string, JsonObject>
    const bank = {
      ...changed(HARBOUR, { 'Old door': { sound: LONGER } }),
      ...{ dials: { fog: 1 }, music: { village: { piece: village.piece } } },
    }
    expect((await withoutMusic(held).bake(bank)).failed).toBe(true)
    // Nothing is wrong with the bank: its layer has the dial that it comes in with.
    expect(shipped(held).dials).toEqual({ danger: 0, fog: 1 })
    await baked(bank)
    expect(shipped(held).dials).toEqual({ fog: 1 })
  })

  it('leaves the folder as it was where it had written nothing', async () => {
    const held = heldGames(UNPACKED)
    await baking({}, held).baked()
    const before = new Map(held.files)
    const { village } = HARBOUR.music as Record<string, JsonObject>
    const music = { village: { ...village, layers: { bells: { parts: ['bell'] } } } }
    expect((await withoutMusic(held).bake({ ...HARBOUR, music })).failed).toBe(true)
    expect(held.files).toEqual(before)
  })
})

describe('the bank that follows a bake while that goes on', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const PATHS = ['sounds.door']
  const bankCalled = (title: string): GameBank => ({ format: 1, title })
  const door = (made: string): KeptThing => ({
    ...{ at: 'sounds/door', made, baked: {}, said: [], loudest: null },
    sizes: { 'sounds/door.wav': [1, 1] },
  })
  const titleIn = ({ files }: Pick<HeldGames, 'files'>): string | undefined =>
    (JSON.parse(String(files.get('harbour/bank.json'))) as GameBank).title
  const recordIn = async (folder: GameFolder): Promise<BakeRecord> => {
    const record = await BakeRecord.open(folder)
    if ('wrong' in record) throw new Error(record.wrong)
    return record
  }

  /** Bakes the bank called "first", and goes on to where the one called "between" follows the next bake. */
  async function followed(held: HeldGames, games: HeldGames['games']): Promise<BakeRecord> {
    const bytes = new Map([['sounds/door.wav', new Uint8Array(1)]])
    const first = await recordIn(held.games.folder('harbour'))
    await first.keep('sounds.door', door('once'), bytes)
    await first.close(bankCalled('first'), PATHS)
    const next = await recordIn(games.folder('harbour'))
    await next.keep('sounds.door', door('again'), bytes)
    next.follow(() => bankCalled('between'), PATHS)
    await vi.advanceTimersByTimeAsync(1000)
    return next
  }

  it('is known to the next one for its own at every write up to the last', async () => {
    const held = heldGames(UNPACKED)
    /** What lay there before each write. */
    const moments: HeldGames['files'][] = []
    const games = writing(held, () => void moments.push(new Map(held.files)))
    const record = await followed(held, games)
    expect(titleIn(held)).toBe('between')
    await record.close(bankCalled('last'), PATHS)
    expect(titleIn(held)).toBe('last')
    expect(moments.map((files) => titleIn({ files }))).toContain('between')
    for (const there of [...moments, held.files]) {
      const later = heldGames(UNPACKED)
      for (const [file, content] of there) later.files.set(file, content)
      expect(await BakeRecord.open(later.games.folder('harbour'))).not.toHaveProperty('wrong')
    }
  })

  it('is not left there where the last one is the same as the first', async () => {
    const held = heldGames(UNPACKED)
    const record = await followed(held, held.games)
    expect(titleIn(held)).toBe('between')
    expect(await record.close(bankCalled('first'), PATHS)).toMatchObject({ isNewBank: false })
    expect(titleIn(held)).toBe('first')
  })

  it('is written before the last one, however long that takes', async () => {
    const held = heldGames(UNPACKED)
    let letGo = (): void => undefined
    const gate = new Promise<void>((resolve) => (letGo = resolve))
    let banks = 0
    const games = writing(held, (file) => {
      if (file !== 'bank.json') return undefined
      banks += 1
      return banks === 1 ? gate : undefined
    })
    const record = await followed(held, games)
    const closed = record.close(bankCalled('last'), PATHS)
    await vi.advanceTimersByTimeAsync(0)
    expect(titleIn(held)).toBe('first')
    letGo()
    await closed
    await vi.advanceTimersByTimeAsync(0)
    expect(titleIn(held)).toBe('last')
  })
})

describe('a bake that ends early', () => {
  it('has written what it was at before it answers', async () => {
    const order: string[] = []
    const held = heldGames(UNPACKED)
    let begin = (): void => undefined
    const begun = new Promise<void>((resolve) => {
      begin = resolve
    })
    const games = writing(held, async (file) => {
      if (file !== 'sounds/door.wav') return
      begin()
      await new Promise((resolve) => setTimeout(resolve, 100))
      order.push('written')
    })
    const { workers } = watched()
    const both = {
      ...{ ...workers, width: 2 },
      run: ((name, input, run) =>
        name === 'sound' && 'recipe' in input && input.recipe.seed === 13
          ? begun.then(() => Promise.reject(new Error('It was ended.')))
          : workers.run(name, input, run)) as typeof workers.run,
    }
    const sounds = { door: { sound: KNOCK }, gate: { sound: { ...KNOCK, seed: 13 } } }
    const { failed } = await baking({ games, workers: both }, held).bake({
      ...{ title: 'Harbour', sounds },
    })
    order.push('answered')
    expect([failed, order]).toEqual([true, ['written', 'answered']])
  })
})

describe('a file that no bake wrote', () => {
  it('is never written over: the sound gets another name, and keeps it', async () => {
    const { files, baked, bake } = baking()
    files.set('harbour/sounds/Old-Door.wav', 'a file of somebody')
    files.set('harbour/music/village/notes.txt', 'words of somebody')
    await baked()
    expect(files.get('harbour/sounds/Old-Door.wav')).toBe('a file of somebody')
    expect(files.get('harbour/music/village/notes.txt')).toBe('words of somebody')
    const [door] = shipped({ files }).sounds?.['Old door'].files ?? []
    expect(door.url).toBe('sounds/old-door-2.wav')
    expect(filesOf(shipped({ files })).some(({ url }) => url.startsWith('music/village/'))).toBe(
      false,
    )
    expect(await baked()).toEqual([])
    const again = changed(HARBOUR, { 'Old door': { sound: { ...KNOCK, seed: 9 } } })
    expect(await baked(again)).toContain('harbour/sounds/old-door-2.wav')
    // Nor is it counted among those that the bank has no use for any more.
    expect((await bake(again)).data?.unused).toEqual([])
  })

  it('is not written over either where it came beside ours, and a sound gets one more file', async () => {
    const { files, baked } = baking()
    const sounds = { knock: { sound: KNOCK } }
    await baked({ title: 'Harbour', sounds })
    files.set('harbour/sounds/knock_2.wav', 'a file of somebody')
    const twice = { knock: { sound: { ...KNOCK, variations: 2 } } }
    await baked({ title: 'Harbour', sounds: twice })
    expect(files.get('harbour/sounds/knock_2.wav')).toBe('a file of somebody')
    expect(filesOf(shipped({ files })).map(({ url }) => url)).toEqual([
      ...['sounds/knock-2.wav', 'sounds/knock-2_2.wav'],
    ])
  })

  it('is no bank to bake over, and neither is one that was changed by hand', async () => {
    const { files, bake, baked } = baking()
    files.set('harbour/bank.json', '{"format":1,"title":"Mine"}')
    files.set('harbour/sounds/mine.wav', 'a file of somebody')
    const before = new Map(files)
    const { text, failed } = await bake()
    expect(failed).toBe(true)
    expect(text).toContain('/games/harbour/bank.json')
    expect(files).toEqual(before)

    files.delete('harbour/bank.json')
    await baked()
    // Whoever keeps it among other files may have it written another way. It is the same bank.
    const kept = JSON.parse(String(files.get('harbour/bank.json'))) as JsonObject
    files.set('harbour/bank.json', JSON.stringify(kept))
    expect(await baked()).toEqual([])
    files.set('harbour/bank.json', JSON.stringify({ ...kept, title: 'My harbour' }))
    expect((await bake(changed(HARBOUR, {}))).failed).toBe(true)
    files.delete('harbour/bank.json')
    expect(await baked()).toEqual(['harbour/bank.json'])
  })
})

describe('a folder whose record is gone', () => {
  it('is said to be that, and what lies there is not written again beside itself', async () => {
    const { files, bake, baked } = baking()
    await baked()
    const record = files.get('harbour/bake.json') ?? ''
    files.delete('harbour/bake.json')
    const before = new Map(files)
    const { text, failed } = await bake()
    expect(failed).toBe(true)
    expect(text).toContain('"/games/harbour/bank.json" has no bake.json beside it')
    expect(text).toContain('Put that back')
    expect(files).toEqual(before)
    files.set('harbour/bake.json', record)
    expect(await baked()).toEqual([])
  })
})

describe('a file that is not used any more', () => {
  it('stays where it is and is named, until somebody takes it away', async () => {
    const { files, baked, bake } = baking()
    await baked()
    const { step, motor } = HARBOUR.sounds as Record<string, JsonObject>
    const less = { ...HARBOUR, sounds: { motor, step: { ...step, variations: 1 } } }
    const gone = ['sounds/old-door.wav', 'sounds/step_2.wav']
    expect((await bake(less)).data?.unused).toEqual(gone)
    expect(shipped({ files }).sounds?.['Old door']).toBeUndefined()
    for (const file of gone) expect(files.has(`harbour/${file}`)).toBe(true)
    expect((await bake(less)).data?.unused).toEqual(gone)
    files.delete('harbour/sounds/step_2.wav')
    expect((await bake(less)).data?.unused).toEqual(['sounds/old-door.wav'])
    // What comes back is there already.
    const back = { ...less, sounds: { ...less.sounds, 'Old door': { sound: KNOCK } } }
    expect(await baked(back)).toEqual([
      ...['harbour/bake.json', 'harbour/bank.json', 'harbour/how-to-play.md'],
    ])
  })

  const { step, motor } = HARBOUR.sounds as Record<string, JsonObject>
  const less = { ...HARBOUR, sounds: { motor, step: { ...step, variations: 1 } } }
  const gone = ['harbour/sounds/old-door.wav', 'harbour/sounds/step_2.wav']

  it('is taken away where that is asked for, and no file goes that a bake did not write', async () => {
    const { files, baked, bake } = baking()
    await baked()
    files.set('harbour/sounds/mine.wav', 'a file of somebody')
    const bytes = gone.reduce((sum, file) => sum + (files.get(file)?.length ?? 0), 0)
    // Asked for without it first: that it goes is no part of what was made then.
    expect((await bake(less)).data).toMatchObject({
      unused: [expect.anything(), expect.anything()],
    })
    const { data } = await bake(less, { tidy: true })
    expect(data).toMatchObject({ made: [], unused: [], tidied: { files: 2, bytes } })
    for (const file of gone) expect(files.has(file)).toBe(false)
    expect(files.has('harbour/sounds/mine.wav')).toBe(true)
    for (const { url } of filesOf(shipped({ files })))
      expect(files.has(`harbour/${url}`)).toBe(true)
    // It is not in the record any more either, so it is made anew where it comes back.
    expect(String(files.get('harbour/bake.json'))).not.toContain('old-door')
    expect(await baked()).toContain('harbour/sounds/old-door.wav')
  })

  it('stays, though it was to go, where the bake did not come to its end', async () => {
    const held = heldGames(UNPACKED)
    await baking({}, held).baked()
    const before = [...held.files.keys()]
    const { village } = HARBOUR.music as Record<string, JsonObject>
    const music = {
      village: { ...village, piece: { ...(village.piece as JsonObject), tempo: 200 } },
    }
    const { failed } = await withoutMusic(held).bake({ ...less, music }, { tidy: true })
    expect(failed).toBe(true)
    expect([...held.files.keys()]).toEqual(expect.arrayContaining(before))
  })
})
