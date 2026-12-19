// The three ways in which a person's ear comes into it, each gone through with
// the tools alone, on a disk that had nothing on it. A call that an answer
// gives is sent as it stands there, so what one tool writes is what the next
// one takes. Nobody listens here: what the person says is made up.

import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { HEADLESS_TOOLS } from '../../headless/tools/list'
import { callTool } from '../../headless/tools/tool'
import {
  dying,
  harmonics,
  hertz,
  noise,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { type NodeHost, nodeHost } from '../host'
import { wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 120_000 })

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** Of its notes one is wrong, in the sixth bar, and two that lie low are a third apart, in the second. */
const PIECE: JsonObject = {
  ...{ title: 'Late light', tempo: 120, key: 'D minor' },
  parts: { keys: { sound: 'felt-piano' }, bass: { sound: 'sub-bass' } },
  sections: {
    A: {
      ...{ bars: 4, chords: 'Dm7 | Bbmaj7 | F6 | C6' },
      play: { keys: 'D4:2 A4:2 | [Bb1 D2]:4 | C5:2 A4:2 | G4:4', bass: { follow: 'bass' } },
    },
    B: {
      ...{ bars: 4, chords: 'Gm7 | Am7 | Bbmaj7 | Dm7' },
      play: { keys: 'D5:2 Bb4:2 | [A4 G#5]:4 | F5:2 D5:2 | [F4 A4]:4', bass: { follow: 'bass' } },
    },
  },
  form: 'A B',
}
const louder = (loudness: number): JsonObject => ({ change: { mix: { loudness } } })

/** A time in a piece, as a person counts it. */
const TIME = /\d:\d\d/

/** A folder laid out as a build is, with the script of the threads in it. */
let dist: string
/** All that a test has on disk. It is the home folder too. */
let base: string
let host: NodeHost

beforeAll(async () => {
  readAssetsFromSource()
  dist = await mkdtemp(join(tmpdir(), 'live-mix-by-ear-dist-'))
  await symlink(src('dsp/wasm'), join(dist, 'wasm'))
  await build({
    entryPoints: [src('node/pool-worker.ts')],
    outfile: join(dist, 'node/pool-worker.mjs'),
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
})

/** The program as it is when it was just started: it has read nothing yet of what is on the disk. */
const started = (): Promise<NodeHost> =>
  nodeHost({
    ...{ out: join(base, 'made'), home: join(base, 'home'), cwd: base },
    ...{ ffmpeg: null, waitMs: Infinity },
    pool: { threads: 2, script: pathToFileURL(join(dist, 'node/pool-worker.mjs')) },
  })

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-by-ear-')))
  vi.stubEnv('HOME', base)
  vi.stubEnv('LIVE_MIX_HOME', join(base, 'the usual home'))
  host = await started()
})

afterEach(async () => {
  await host.close()
  await rm(base, { recursive: true })
  vi.unstubAllEnvs()
})

afterAll(async () => {
  setAssetReader(undefined)
  await rm(dist, { recursive: true })
})

/** What the tool of this name answers. */
async function answer(name: string, args: JsonObject = {}) {
  const [tool] = HEADLESS_TOOLS.filter((each) => each.name === name)
  return callTool(tool, args, host)
}

/** The same, where it did what was asked. */
async function call(name: string, args?: JsonObject): Promise<string> {
  const { text, failed } = await answer(name, args)
  expect(failed, text).toBeUndefined()
  return text
}

/** The call of a tool that an answer gives, as it stands there. */
function given(text: string, tool: string): JsonObject {
  const from = text.indexOf('{', text.indexOf(tool))
  for (let end = text.indexOf('}', from); end > from; end = text.indexOf('}', end + 1)) {
    try {
      return JSON.parse(text.slice(from, end + 1)) as JsonObject
    } catch {
      // It goes on behind the next one.
    }
  }
  throw new Error(`no call of ${tool} is given: ${text}`)
}

/** The call that a reel gives for what they say, with a yes, a no and one they cannot tell in turn. */
function answered(reel: string) {
  const [, last = reel.match(/^\d\. at /gm)?.length] = /, 1 to (\d): /.exec(reel) ?? []
  const numbers = Array.from({ length: Number(last) }, (_, index) => index + 1)
  const [unsure, yes, no] = [0, 1, 2].map((rest) => numbers.filter((nth) => nth % 3 === rest))
  return { ...given(reel, 'keep_verdict'), yes, no, unsure }
}

/** Writes a sound into a folder, and gives its place. */
async function recorded(folder: string, name: string, samples: Float32Array): Promise<string> {
  const place = join(base, folder, `${name}.wav`)
  await mkdir(join(base, folder), { recursive: true })
  await writeFile(place, wavOf(samples))
  return place
}

it('what is said of a piece is asked about where it is heard, and one place is spoilt every fourth time', async () => {
  expect(await call('make_music', { piece: PIECE })).toContain('late-light@1 is made.')
  // Once they have answered it, it is asked about again where a call names it.
  const again = { of: 'late-light', only: ['clash', 'low_thirds'] }
  for (const nth of [1, 2, 3]) {
    const reel = await call('make_reel', nth === 1 ? { of: 'late-light' } : again)
    expect(reel).toContain(`reel-of-late-light@${nth} is made`)
    expect(reel).toMatch(/\n1\. at \d:\d\d \(bar \d\): Do(es)? .*\?\n/)
    const kept = await call('keep_verdict', answered(reel))
    expect(kept).toContain(`Kept for reel-of-late-light@${nth}, which was cut from late-light@1.`)
    expect(kept).toContain('\nThe report was right about ')
  }

  const blind = await call('make_reel', again)
  expect(blind).toContain('It is a blind one, as every fourth is.')
  // Whoever sends the answers cannot tell which place it is, nor find out.
  expect(blind).not.toMatch(TIME)
  for (const tool of ['measure_audio', 'read_notes']) {
    expect((await answer(tool, { of: 'reel-of-late-light@4' })).failed, tool).toBe(true)
  }
  const beside = join(base, 'made/reel-of-late-light')
  const texts = (await readdir(beside)).filter((name) => name.endsWith('@4.json'))
  expect(texts).toHaveLength(1)
  expect(await readFile(join(beside, texts[0]), 'utf8')).not.toMatch(/spoil|truth|clean|"at"/)
  // Any place can be the one, and what they cannot tell of it is not counted.
  const { no, unsure, ...rest } = answered(blind)
  const said = { ...rest, no: [...no, ...unsure] }
  const told = await call('keep_verdict', said)
  const spoilt = /\n- (\d), at \d:\d\d in [AB], bar \d: it was spoilt on purpose/.exec(told)
  expect(spoilt, told).not.toBeNull()

  const score = await call('keep_verdict')
  expect(score).toMatch(/\n- (clash|low_thirds): heard 1 time\n/)
  const isHeard = !said.no.includes(Number(spoilt?.[1]))
  const times = isHeard ? '1 time' : '0 times'
  expect(score).toContain(`\nIn blind reels they said yes to what was spoilt ${times} in 1`)
})

it('a sound is chosen among others by ear, and what is turned down is not offered again', async () => {
  const note = (midi: number, fall: number): Float32Array =>
    shaped(tone(1.5, hertz(midi), harmonics(1, 6)), (at) => 0.3 * dying(fall)(at))
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  for (let midi = 36; midi <= 80; midi += 4) {
    const name = `Piano ${names[midi % 12]}${Math.floor(midi / 12) - 1}`
    await recorded('Packs/Old Piano', name, note(midi, 2))
  }
  await recorded('Packs/Upright', 'Soft Upright Piano C4', note(60, 4))
  const added = await call('add_sounds', { folder: join(base, 'Packs') })
  expect(added).toContain('1 instrument and 13 sounds')

  const pianos = async (): Promise<string[]> =>
    [
      ...(await call('find_sounds', { text: 'piano', from: 'library' })).matchAll(
        /^- \S+ "([^"]*)"/gm,
      ),
    ].map(([, name]) => name)
  expect(await pianos()).toEqual(['Piano', 'Soft Upright Piano C4'])

  const sounds = ['felt-piano', 'Piano', 'Soft Upright Piano C4']
  const trial = await call('try_sounds', { sounds, as: 'chords' })
  for (const [index, name] of sounds.entries()) {
    expect(trial).toMatch(new RegExp(`\\n${index + 1}\\. .*${name}.*, from \\d:\\d\\d`))
  }
  const { of } = given(trial, 'keep_verdict')
  const said = { said: 'the second one is tinny', liked: ['1'], reject: ['2'], whole: 'folder' }
  const kept = await call('keep_verdict', { of, ...said })
  expect(kept).toContain('A part plays it with {"sound":"felt-piano","preset":"Felt"}.')
  expect(kept).toContain('is offered again ("the second one is tinny").')
  expect(await pianos()).toEqual(['Soft Upright Piano C4'])

  const text = await call('find_sounds', { text: 'piano', from: 'library' })
  expect(text).toContain('12 were left out')
  await call('keep_verdict', given(text, 'keep_verdict'))
  expect(await pianos()).toEqual(['Piano', 'Soft Upright Piano C4'])

  // Said of the sound in the library it is the same no, also to a program that begins with a search.
  const id = /lib:\w+(?= "Soft Upright Piano C4")/.exec(
    await call('find_sounds', { text: 'piano' }),
  )
  await call('label_sound', { sound: id?.[0] ?? '', rejected: 'too soft', person: true })
  await host.close()
  host = await started()
  expect(await pianos()).toEqual(['Piano'])
  // Nor does a part get it that asks for one in words.
  const piece: JsonObject = {
    ...{ title: 'One bar', tempo: 120, parts: { keys: { sound: 'upright piano' } } },
    sections: { A: { bars: 1, play: { keys: 'D4:2 A4:2' } } },
  }
  expect(await call('make_music', { piece, check: true })).toMatch(
    /\n- parts\.keys\.sound: "upright piano" would be \S+ "Soft Upright Piano C4", which was rejected \("too soft"\): .* The next nearest was taken: /,
  )
})

it('a file that is turned down while it is in no library is not offered once its folder is added', async () => {
  const note = shaped(tone(1.5, hertz(60), harmonics(1, 6)), (at) => 0.3 * dying(3)(at))
  const file = await recorded('Packs', 'Attic Piano C4', note)
  const { of } = given(await call('try_sounds', { sounds: [file, 'felt-piano'] }), 'keep_verdict')
  await call('keep_verdict', { of, said: 'it hums', reject: ['1'] })
  // What was said of it is kept, and nobody asked for its folder to be added.
  const none = "None of the person's own sounds are in the library yet."
  expect(await call('sound_folders')).toContain(none)
  expect(await call('find_sounds', { text: 'piano' })).toContain(none)

  await call('add_sounds', { folder: join(base, 'Packs') })
  const found = await call('find_sounds', { text: 'piano', from: 'library' })
  expect(found).not.toMatch(/^- \S+ "Attic Piano C4"/m)
  await call('keep_verdict', given(found, 'keep_verdict'))
  const again = await call('find_sounds', { text: 'piano', from: 'library' })
  expect(again).toMatch(/^- \S+ "Attic Piano C4"/m)
})

/** Three recordings of noise, by their places. */
const takes = (): Promise<string[]> =>
  Promise.all(
    [1, 2, 3].map((nth) => {
      const low = tone(3, 80 + 20 * nth, [[1, 0.2]])
      // Each is driven harder than the one before it into the same end, so it is denser.
      const all = noise(3, 0.3 * nth, nth).map(
        (value, i) => Math.max(Math.min(value, 0.3), -0.3) + low[i],
      )
      return recorded('Takes', `Take ${nth}`, all)
    }),
  )
/** Only a last limiter that holds it hard makes a piece as dense as those are. */
const DENSE: JsonObject = { ...PIECE, mix: { loudness: -8 } }

it('a piece is read beside recordings that a person names, in what it is asked about too', async () => {
  const made = await call('make_profile', { name: 'evening takes', of: await takes() })
  expect(made).toContain('"evening takes" is kept')
  const { profile } = given(made, 'evening takes" is kept')
  expect(profile).toBe('evening takes')

  const beside = /\ntoo_peaky\b.* beside those 3 recordings: /
  const first = await call('make_music', { piece: DENSE, profile })
  expect(first).toMatch(/ outside "evening takes" in /)
  expect(first).toMatch(beside)
  expect(first).toMatch(
    /; (?:at -8 LUFS )?its last limiter [^;]*makes it [\d.]+ dB denser[^;]*: leave /,
  )
  const next = await call('make_music', { from: 'late-light', ...louder(-7.5) })
  expect(next).toMatch(beside)
  expect(next).toContain('\nsince late-light@1: ')

  // It is asked about where the peaks are held down, which as loud as that is done hard.
  const only = ['too_peaky']
  const reel = await call('make_reel', { of: 'late-light', only })
  expect(reel).toContain('Do the hits sound pressed flat here?')
  const kept = await call('keep_verdict', answered(reel))
  expect(kept).toContain('\nThe report was right about too_peaky')

  // Measured beside an even mix it goes by them all the same, until it is told to go by none.
  const even = '\nbalance, in dB beside an even mix that is as loud: '
  expect(await call('measure_audio', { of: 'late-light', profile: 'none' })).toContain(even)
  expect(await call('measure_audio', { of: 'late-light' })).toMatch(beside)
  expect(await call('make_music', { from: 'late-light', profile: 'none' })).toContain(even)
  // An even mix knows nothing of high peaks, and neither does what is made after that.
  expect((await answer('make_reel', { of: 'late-light', only })).text).toContain('has no too_peaky')
  const after = await call('make_music', { from: 'late-light', ...louder(-14) })
  expect(after).toContain(even)
  expect(after).not.toContain('evening takes')
  expect(after).not.toContain('beside those')
})

it('a reel is answered on what it asks, also where the recordings behind that were forgotten meanwhile', async () => {
  const [name, only] = ['evening takes', ['too_peaky']]
  await call('make_profile', { name, of: await takes() })
  await call('make_music', { piece: DENSE, profile: name })
  const reel = await call('make_reel', { of: 'late-light', only })
  await call('make_profile', { name, forget: true })
  // Nothing says that of the piece any more.
  expect((await answer('make_reel', { of: 'late-light', only })).text).toContain('has no too_peaky')
  expect(await call('keep_verdict', answered(reel))).toContain(
    '\nThe report was right about too_peaky',
  )
})
