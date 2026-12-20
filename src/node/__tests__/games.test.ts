// The folder of a game on a disk, and the program that packs its sounds: that
// files are there whole or not at all, that nothing is written anywhere else,
// and that a packed sound lies where the bank says it does. The last part needs
// ffmpeg itself and is skipped where there is none.

import { execFile } from 'node:child_process'
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { hostOf } from '../../headless/__tests__/tools-support'
import { type PackedFormat } from '../../headless/game/games'
import { packed, packingOf } from '../../headless/game/pack'
import { inline, type Jobs, type Workers } from '../../headless/jobs'
import { bakeGameAudio } from '../../headless/tools/bake-game-audio'
import { callTool, type ToolAnswer } from '../../headless/tools/tool'
import { gamesIn } from '../games'
import { nodeHost } from '../host'
import { findFfmpeg } from '../library/ffmpeg'

// A program is started for each sound that is packed, beside whatever else a machine has to do.
vi.setConfig({ testTimeout: 30_000 })

let base: string
const at = (...names: string[]) => join(base, ...names)

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-games-')))
})

afterEach(() => rm(base, { recursive: true }))

/** The folder of a game, and where it is. */
function harbour() {
  const folder = gamesIn(at('out'), null).folder('harbour')
  return { folder, its: (...names: string[]) => join(folder.path, ...names) }
}

/** All that lies in a folder, hidden or not. */
const allIn = async (path: string): Promise<string[]> =>
  (await readdir(path, { recursive: true })).sort()

describe('the folder of a game', () => {
  it('is under the output folder, and is made with its first file', async () => {
    const { folder, its } = harbour()
    expect(folder.path.startsWith(at('out'))).toBe(true)
    expect(await folder.files()).toEqual([])
    await expect(stat(at('out'))).rejects.toThrow('ENOENT')
    await folder.write('music/village/1-a_main.webm', Uint8Array.of(1, 2, 3))
    await folder.write('bank.json', '{"format":1}\n')
    expect(new Uint8Array(await readFile(its('music', 'village', '1-a_main.webm')))).toEqual(
      Uint8Array.of(1, 2, 3),
    )
    expect(await folder.read('bank.json')).toBe('{"format":1}\n')
    expect([...(await folder.files())].sort()).toEqual(['bank.json', 'music/village/1-a_main.webm'])
  })

  it('lists what a person put there, and nothing that is hidden', async () => {
    const { folder, its } = harbour()
    await folder.write('sounds/door.wav', 'door')
    await mkdir(its('mine', 'old'), { recursive: true })
    await writeFile(its('mine', 'old', 'Notes.txt'), '')
    await writeFile(its('.DS_Store'), '')
    await mkdir(its('.git'))
    await writeFile(its('.git', 'config'), '')
    await symlink(at('elsewhere'), its('link'))
    expect([...(await folder.files())].sort()).toEqual(
      ['link', 'mine/old/Notes.txt', 'sounds/door.wav'].sort(),
    )
  })

  it('has a file whole or as it was: whoever reads the old one reads on', async () => {
    const { folder, its } = harbour()
    await folder.write('sounds/door.wav', 'the old door')
    const reading = await open(its('sounds', 'door.wav'))
    try {
      await folder.write('sounds/door.wav', 'a new one')
      expect(await reading.readFile('utf8')).toBe('the old door')
    } finally {
      await reading.close()
    }
    expect(await readFile(its('sounds', 'door.wav'), 'utf8')).toBe('a new one')

    // Something stands in the way that is no file. Nothing is left of the try.
    await mkdir(its('sounds', 'bell.wav', 'mine'), { recursive: true })
    const before = await allIn(folder.path)
    await expect(folder.write('sounds/bell.wav', 'bell')).rejects.toThrow(
      `Nothing can be kept in "${folder.path}"`,
    )
    expect(await allIn(folder.path)).toEqual(before)
  })

  it('is left for no other one, by a path or by a link', async () => {
    const { folder, its } = harbour()
    await folder.write('bank.json', '{}')
    await expect(folder.write('../../../x.wav', 'x')).rejects.toThrow('outside')
    await expect(folder.write(at('x.wav'), 'x')).rejects.toThrow('outside')
    await mkdir(at('elsewhere'))
    await symlink(at('elsewhere'), its('sounds'))
    await expect(folder.write('sounds/door.wav', 'door')).rejects.toThrow(
      `"${its('sounds')}" is a link to another place`,
    )
    expect(await allIn(at('elsewhere'))).toEqual([])
    expect((await readdir(base)).sort()).toEqual(['elsewhere', 'out'])
    await writeFile(at('elsewhere', 'mine.json'), '{}')
    await expect(folder.read('sounds/mine.json')).rejects.toThrow('is a link to another place')
    // Nor is the bank of another folder read through one.
    const { folder: forest } = { folder: gamesIn(at('out'), null).folder('forest') }
    await symlink(folder.path, forest.path)
    await expect(forest.files()).rejects.toThrow('is a link to another place')
  })
})

describe('a file of a game that is to go', () => {
  it('goes with what it weighed told, and nothing goes that is none or lies elsewhere', async () => {
    const { folder, its } = harbour()
    await folder.write('sounds/door.wav', 'door')
    await folder.write('sounds/bell.wav', 'bell')
    expect(await folder.remove('sounds/door.wav')).toBe(4)
    expect(await folder.files()).toEqual(['sounds/bell.wav'])
    expect(await folder.remove('sounds/door.wav')).toBeUndefined()

    await mkdir(at('elsewhere'))
    await writeFile(at('elsewhere', 'mine.wav'), 'mine')
    await symlink(at('elsewhere', 'mine.wav'), its('sounds', 'link.wav'))
    await mkdir(its('sounds', 'folder.wav'))
    await symlink(at('elsewhere'), its('music'))
    const before = await allIn(base)
    expect(await folder.remove('sounds/link.wav')).toBeUndefined()
    expect(await folder.remove('sounds/folder.wav')).toBeUndefined()
    await expect(folder.remove('music/mine.wav')).rejects.toThrow('is a link to another place')
    await expect(folder.remove('../../../elsewhere/mine.wav')).rejects.toThrow('outside')
    expect(await allIn(base)).toEqual(before)
  })

  it('is no bank, no record and nothing of another game, whatever a damaged record names', async () => {
    const host = hostOf({ games: gamesIn(at('out'), null) })
    const knock = { title: 'Knock', layers: { wood: { kind: 'struck', ring: 0.1 } } }
    const bake = (title: string, names: readonly string[], more = {}) => {
      const sounds = Object.fromEntries(names.map((name) => [name, { sound: knock }]))
      return callTool(bakeGameAudio, { bank: { title, sounds }, ...more }, host)
    }
    await bake('Town', ['door'])
    await bake('Harbour', ['door', 'bell', 'oar'])
    const { its } = harbour()
    // One of its files was put elsewhere since, with a link to it in its place.
    await rename(its('sounds', 'oar.wav'), at('oar.wav'))
    await symlink(at('oar.wav'), its('sounds', 'oar.wav'))
    const record = JSON.parse(await readFile(its('bake.json'), 'utf8')) as { files: unknown[] }
    const others = ['bank.json', 'bake.json', '../town/bank.json', at('oar.wav'), 'sounds', '', 5]
    const files = [...record.files, ...others]
    await writeFile(its('bake.json'), JSON.stringify({ ...record, files }))
    const { data, text } = await bake('Harbour', ['bell'], { tidy: true })
    expect(data).toMatchObject({ tidied: { files: 1 }, unused: ['sounds/oar.wav'] })
    expect(text).toContain('left where they are, since a bake takes no link away: sounds/oar.wav.')
    expect(await allIn(join(at('out'), 'game_audio'))).toEqual([
      ...['harbour', 'harbour/bake.json', 'harbour/bank.json', 'harbour/how-to-play.md'],
      ...['harbour/sounds', 'harbour/sounds/bell.wav', 'harbour/sounds/oar.wav'],
      ...['town', 'town/bake.json', 'town/bank.json', 'town/how-to-play.md'],
      ...['town/sounds', 'town/sounds/door.wav'],
    ])
    expect((await readFile(at('oar.wav'))).length).toBeGreaterThan(1000)
  })
})

describe('what packs a sound', () => {
  /** A script in the place of ffmpeg, which writes what it was told into the file it is to make. */
  async function standIn(then = ''): Promise<string> {
    const told = `for last in "$@"; do :; done\nprintf '%s ' "$@" > "\${last#file:}"`
    await writeFile(at('ffmpeg'), `#!/bin/sh\n${told}\n${then}\n`, { mode: 0o755 })
    return at('ffmpeg')
  }
  const encodeBy = (ffmpeg: string | null) => {
    const { encode } = gamesIn(at('out'), ffmpeg)
    if (!encode) throw new Error('nothing packs')
    return encode
  }
  const wav = Uint8Array.of(1, 2, 3)

  it('is told what to write, and leaves nothing behind', async () => {
    // A place of its own for what is left behind, since other tests make folders at the same time.
    await mkdir(at('tmp'))
    vi.stubEnv('TMPDIR', at('tmp'))
    onTestFinished(() => void vi.unstubAllEnvs())
    const encode = encodeBy(await standIn())
    const said = new TextDecoder().decode(await encode(wav, { format: 'opus', kbps: 96 }))
    expect(said).toContain('-b:a 96k -c:a libopus')
    expect(said).toContain('-f webm')
    const other = new TextDecoder().decode(await encode(wav, { format: 'mp3', kbps: 192 }))
    expect(other).toContain('-b:a 192k -c:a libmp3lame')
    expect(await readdir(at('tmp'))).toEqual([])
  })

  it('says why it did not, and the sounds are WAV then', async () => {
    const encode = encodeBy(await standIn(`echo "Unknown encoder 'libopus'" >&2\nexit 1`))
    const { format, why } = await packingOf('opus', encode)
    expect([format, why]).toEqual([
      'wav',
      "The WEBM file could not be written. ffmpeg says: Unknown encoder 'libopus'.",
    ])
    const none = await packingOf('opus', encodeBy(null))
    expect(none.format).toBe('wav')
    expect(none.why).toContain('Install it')
  })
})

describe('a bake on a disk', () => {
  it('writes a game there, and nothing at all the second time', async () => {
    const host = hostOf({ games: gamesIn(at('out'), null) })
    const wood = { kind: 'struck', ring: 0.1 }
    const knock = { title: 'Knock', layers: { wood } }
    const bank = { title: 'Harbour', sounds: { knock: { sound: knock } } }
    const first = await callTool(bakeGameAudio, { bank }, host)
    expect(first.failed).toBeUndefined()
    const { folder, its } = harbour()
    expect(await allIn(folder.path)).toEqual([
      ...['bake.json', 'bank.json', 'how-to-play.md', 'sounds', 'sounds/knock.wav'],
    ])
    const times = async () =>
      Promise.all(
        ['bake.json', 'bank.json', 'how-to-play.md', 'sounds/knock.wav'].map(async (file) => {
          const { mtimeMs, ino } = await stat(its(file))
          return [mtimeMs, ino]
        }),
      )
    const before = await times()
    const again = await callTool(bakeGameAudio, { bank }, host)
    expect(again.text).toContain('nothing was changed')
    expect(await times()).toEqual(before)
  })

  it('is one at a time: another program is told so, and writes nothing in between', async () => {
    const knock = (seed: number) => ({
      ...{ title: 'Knock', seed },
      layers: { wood: { kind: 'struck', ring: 0.1 } },
    })
    /** A program of its own that bakes two sounds into the folder of the harbour. */
    const bake = (seed: number, workers: Workers = inline) => {
      const sounds = { door: { sound: knock(seed) }, bell: { sound: knock(seed + 1) } }
      const host = hostOf({ games: gamesIn(at('out'), null), workers })
      return callTool(bakeGameAudio, { bank: { title: 'Harbour', sounds } }, host)
    }
    const meanwhile: ToolAnswer[] = []
    const first = await bake(1, {
      width: 1,
      run: (name, input, run) => {
        const done = bake(5).then((answer): Promise<unknown> => {
          meanwhile.push(answer)
          return inline.run(name, input, run)
        })
        return done as ReturnType<Jobs[typeof name]>
      },
    })
    expect(first.text).toContain('2 things were made')
    expect(meanwhile.length).toBeGreaterThan(1)
    for (const { text, failed } of meanwhile) {
      expect(failed).toBe(true)
      expect(text).toContain(`Another program is baking into "${harbour().folder.path}"`)
      expect(text).toContain(`process ${process.pid}`)
    }
    expect((await bake(1)).text).toContain('nothing was changed')

    // One that failed keeps nobody out.
    const failing = await bake(5, {
      width: 1,
      run: (_name) => Promise.reject(new Error('It was ended.')) as ReturnType<Jobs[typeof _name]>,
    })
    expect(failing.failed).toBe(true)
    expect((await bake(5)).text).toContain('2 things were made')
  })

  it('is told of a line that is not there with what a bank can say of its place', async () => {
    const host = await nodeHost({ out: at('out'), home: at('home'), ffmpeg: null, cwd: base })
    const lines = { hello: { file: 'hello.wav' } }
    /** What is said of the line, where its folder is given as this. */
    const saidOf = async (folder?: string): Promise<string> => {
      const args = { bank: { title: 'Harbour', lines }, ...(folder !== undefined && { folder }) }
      return (await callTool(bakeGameAudio, args, host)).text
    }
    const [here, there] = [await saidOf(), await saidOf('voices')]
    expect(here).toContain(`There is no file at "${at('hello.wav')}"`)
    expect(there).toContain(`There is no file at "${at('voices', 'hello.wav')}"`)
    // By its whole place, which a call would name it by, a bank does not take it.
    for (const text of [here, there]) {
      expect(text).not.toContain('Name it by')
      expect(text).toContain('Send the whole path of the folder that it is in as "folder"')
    }
    await host.close()
  })

  it('is what the tools on a computer do', async () => {
    const host = await nodeHost({ out: at('out'), home: at('home'), ffmpeg: null })
    expect(host.games?.folder('harbour').path).toBe(harbour().folder.path)
    await host.close()
  })
})

// --- With ffmpeg itself ---------------------------------------------------------------------------

const RATE = 48_000
const ffmpeg = findFfmpeg()

/** A tone that is there from its first frame to its last, and goes round if it has whole turns. */
const tone = (frames: number, turns: number): PlanarAudio => ({
  sampleRate: RATE,
  channels: [0.5, 0.4].map((gain, side) =>
    Float32Array.from(
      { length: frames },
      (_, i) => gain * Math.sin((2 * Math.PI * turns * i) / frames + side),
    ),
  ),
})

describe.skipIf(!ffmpeg)('a sound that ffmpeg itself has packed', () => {
  const real = ffmpeg ?? ''

  /** Packs a sound, unpacks it with another reader, and cuts out what the bank says it is. */
  async function thereAndBack(audio: PlanarAudio, round: boolean, format: PackedFormat) {
    const { encode } = gamesIn(at('out'), real)
    const packing = await packingOf(format, encode)
    expect(packing.format).toBe(format)
    const { bytes, ending, start, frames } = await packed({ audio, round }, 'bed', packing)
    const file = at(`sound${ending}`)
    await writeFile(file, bytes)
    const { stdout } = await promisify(execFile)(
      real,
      ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'],
      { encoding: 'buffer', maxBuffer: 2 ** 28 },
    )
    const all = new Float32Array(new Uint8Array(stdout).buffer)
    const channels = [0, 1].map((side) =>
      Float32Array.from({ length: frames }, (_, i) => all[2 * (start + i) + side]),
    )
    return { channels, bytes }
  }

  it.each(['opus', 'mp3'] as const)(
    'begins and ends where the bank says it does, as %s',
    async (format) => {
      const audio = tone(RATE, 440)
      const { channels, bytes } = await thereAndBack(audio, false, format)
      const loudness = (samples: Float32Array, from: number, to: number) =>
        Math.sqrt(samples.subarray(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from))
      // It is as loud as it was from its first millisecond to its last, with silence around it in the file.
      for (const from of [48, RATE - 480]) {
        const [is, was] = [channels, audio.channels].map(([left]) =>
          loudness(left, from, from + 432),
        )
        expect(is / was).toBeGreaterThan(0.9)
      }
      // A second of it in two channels takes 192 KB as WAV.
      expect(bytes.length).toBeLessThan(40_000)
      // What was packed once and is packed again is the same file.
      expect((await thereAndBack(audio, false, format)).bytes).toEqual(bytes)
    },
  )

  it.each(['opus', 'mp3'] as const)('goes round with no click, as %s', async (format) => {
    const audio = tone(RATE, 331)
    /** The most that a frame lies off the line through the two before it, where the end meets the beginning and anywhere. */
    const bent = ([samples]: readonly Float32Array[]) => {
      const bend = (i: number): number => {
        const [a, b, c] = [i - 2, i - 1, i].map((n) => samples[(n + RATE) % RATE])
        return Math.abs(c - 2 * b + a)
      }
      let most = 0
      for (let i = 2; i < RATE; i += 1) most = Math.max(most, bend(i))
      return { most, join: Math.max(bend(0), bend(1)) }
    }
    const { most, join } = bent((await thereAndBack(audio, true, format)).channels)
    expect(join).toBeLessThan(2 * most)
    // With silence around it in the file, the coder has rounded off both ends.
    const cut = bent((await thereAndBack(audio, false, format)).channels)
    expect(cut.join).toBeGreaterThan(2 * most)
  })
})
