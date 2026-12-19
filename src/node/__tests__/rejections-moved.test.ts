// What a person rejected in a folder of their library, while they put their disk
// in order: a folder is moved, taken out and named again, or another one is named
// in its place, one after the other, and files are thrown away. It stays out for
// as long as that is the same folder, and nothing else goes with it.

import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { answerOf, type Said, say, searched } from '../../headless/__tests__/rejections-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf } from '../../headless/__tests__/tools-support'
import { inline } from '../../headless/jobs'
import { addSounds } from '../../headless/tools/add-sounds'
import { fetchSounds } from '../../headless/tools/fetch-sounds'
import { type ToolHost } from '../../headless/tools/host'
import { memoryRecords, type Records } from '../../headless/tools/records'
import { rejectedList } from '../../headless/tools/say-rejected'
import { dying, harmonics, hertz, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

let base: string
let library: DiskLibrary
let host: ToolHost
/** The names of the files so far. Two of one name have the same sound in them, wherever they lie. */
let sounds: string[]

beforeEach(async () => {
  sounds = []
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-moved-')))
  library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg: null })
  host = hostOf({ library })
})
afterEach(async () => {
  await library.close()
  await rm(base, { recursive: true })
})

/** Folders by their paths, each with the names of the files in it. */
type Files = Readonly<Record<string, readonly string[]>>

async function put(files: Files): Promise<void> {
  for (const [folder, names] of Object.entries(files)) {
    await mkdir(join(base, folder), { recursive: true })
    for (const name of names) {
      if (!sounds.includes(name)) sounds.push(name)
      const pitch = 40 + sounds.indexOf(name)
      const struck = shaped(tone(pitch / 200, hertz(pitch), harmonics(1, 4)), dying(0.1))
      await writeFile(join(base, folder, `${name}.wav`), wavOf(struck))
    }
  }
}

const numbered = (name: string, from: number, to: number): readonly string[] =>
  Array.from({ length: to - from + 1 }, (_, index) => `${name} ${from + index}`)
const thuds = (from: number, to: number): readonly string[] => numbered('Thud', from, to)
const claps = (from: number, to: number): readonly string[] => numbered('Clap', from, to)

/**
 * Does what a person does: `add` names a folder to the library, `fetch` has a
 * link bring one there, and `out` takes one out of it. `read` names it in a
 * program that writes nothing anew of what was rejected. It gives what the tool
 * answers, where there is one for it.
 */
async function does(step: string): Promise<string> {
  const [, what, from, to = ''] = /^(\w+) (.+?)(?: to (.+))?$/.exec(step) ?? []
  const [at, then] = [from, to].map((path) => join(base, path))
  if (what === 'add') return answerOf(addSounds, { folder: at }, host)
  if (what === 'out') return answerOf(addSounds, { folder: at, forget: true }, host)
  if (what === 'fetch') {
    const order = { link: 'https://files.example/pack.zip', name: 'Pack', library: true }
    const brought = { folder: at, bytes: 2 ** 20, left: [] }
    const bringing: ToolHost = { ...host, fetchSounds: () => Promise.resolve(brought) }
    return answerOf(fetchSounds, order, bringing)
  }
  if (what === 'read') await library.add(at)
  else if (what === 'delete') await rm(at)
  else {
    await mkdir(dirname(then), { recursive: true })
    await rename(at, then)
  }
  return ''
}

/** Which of the thuds that are on the disk are offered, by the names of their files. */
async function offered(): Promise<readonly string[]> {
  const { own } = await searched(host, { text: 'thud', from: 'library', limit: 40 })
  const all = own.flatMap((id) => library.get(id)?.places.filter(({ away }) => !away) ?? [])
  return [...new Set(all.map(({ path }) => basename(path, '.wav')))].sort()
}

interface Row {
  readonly what: string
  readonly files: Files
  /** What is done before anything is rejected, from the first folder that is named on. */
  readonly first: readonly string[]
  readonly reject: string
  readonly whole?: Said['whole']
  readonly then: readonly string[]
  readonly left: readonly string[]
  /** Where it is told to lie. */
  readonly at: string
}

const KETTLE: Files = { Kettle: thuds(1, 3), 'Kettle/Low': thuds(4, 4) }
const KOEDER = 'Köder'.normalize('NFC')
const DRUMS: Files = { 'Drums/Old': thuds(1, 3), 'Drums/New': thuds(4, 6) }
const MUSIC: Files = {
  ...{ 'Music/Keys/Old': thuds(1, 2), 'Music/Keys/New': thuds(3, 3), 'Music/Pads': thuds(4, 4) },
}
/** A folder is moved after it was taken out, and named where it is then. */
const anew = (from: string, to: string): readonly string[] => [
  ...[`out ${from}`, `move ${from} to ${to}`, `add ${to}`],
]
/** A folder is moved, and named where it is then: the library knows it by its files. */
const moved = (from: string, to: string): readonly string[] => [
  ...[`move ${from} to ${to}`, `add ${to}`],
]

describe('a folder that a person rejected', () => {
  it.each<Row>([
    {
      what: 'was named by itself, and has another name once it is named again',
      ...{ files: KETTLE, first: ['add Kettle'], reject: 'Kettle' },
      ...{ then: anew('Kettle', 'Pots'), left: [], at: 'Pots' },
    },
    {
      what: 'was named by itself, has another name, and is taken out and named again after that',
      ...{ files: KETTLE, first: ['add Kettle'], reject: 'Kettle' },
      ...{ then: [...moved('Kettle', 'Pots'), 'out Pots', 'add Pots'], left: [], at: 'Pots' },
    },
    {
      what: 'was named by itself, was named again, and has another name after that',
      ...{ files: KETTLE, first: ['add Kettle'], reject: 'Kettle' },
      ...{ then: ['out Kettle', 'add Kettle', ...moved('Kettle', 'Pots')], left: [], at: 'Pots' },
    },
    {
      what: 'has a series right in it, and another name once it is named again',
      ...{ files: KETTLE, first: ['add Kettle'], reject: 'Kettle/Thud 1.wav', whole: 'series' },
      ...{ then: anew('Kettle', 'Pots'), left: ['Thud 4'], at: 'Pots/Thud #' },
    },
    {
      what: 'has an accent in its name, and is moved to a disk that writes that in the other way',
      files: { [`Drums/${KOEDER}`]: thuds(1, 3), 'Drums/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: `Drums/${KOEDER}` },
      then: [
        ...['out Drums', `move Drums/${KOEDER} to Disk/Drums/${KOEDER.normalize('NFD')}`],
        ...['move Drums/New to Disk/Drums/New', 'add Disk/Drums'],
      ],
      ...{ left: thuds(4, 6), at: `Disk/Drums/${KOEDER}` },
    },
    {
      what: 'lies beside a larger one that has some of the same sounds, and is moved',
      files: { 'Full/Kicks': thuds(1, 6), 'Sampler/Kicks': [...thuds(1, 2), 'Thud Own'] },
      ...{ first: ['add Full', 'add Sampler'], reject: 'Sampler/Kicks' },
      then: anew('Sampler', 'Packs/Sampler'),
      ...{ left: thuds(1, 6), at: 'Packs/Sampler/Kicks' },
    },
    {
      what: 'lies beside another one with just the same sounds, and is moved',
      files: { 'Full/Kicks': thuds(1, 3), 'Sampler/Kicks': thuds(1, 3) },
      ...{ first: ['add Full', 'add Sampler'], reject: 'Sampler/Kicks' },
      then: ['out Sampler', 'add Full', ...moved('Sampler', 'Packs/Sampler')],
      ...{ left: thuds(1, 3), at: 'Packs/Sampler/Kicks' },
    },
    {
      what: 'is taken out, where a larger one has some of the same sounds',
      files: { 'Full/Kicks': thuds(1, 6), 'Sampler/Kicks': thuds(1, 2) },
      ...{ first: ['add Sampler', 'add Full'], reject: 'Sampler/Kicks' },
      ...{ then: ['out Sampler'], left: thuds(1, 6), at: 'Sampler/Kicks' },
    },
    {
      what: 'had more thrown away before than is in it, and gets more before it is moved',
      files: {
        ...{ 'Drums/Old': [...claps(1, 9), ...thuds(1, 3)], 'Drums/New': claps(10, 15) },
        Loose: thuds(10, 13),
      },
      first: [
        'add Drums',
        ...claps(1, 9).map((each) => `delete Drums/Old/${each}.wav`),
        'add Drums',
      ],
      reject: 'Drums/Old',
      then: [
        ...thuds(10, 13).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
        ...anew('Drums', 'Disk/Drums'),
      ],
      ...{ left: [], at: 'Disk/Drums/Old' },
    },
    {
      what: 'has lost four of the eight sounds that it was known by, and is moved',
      files: { 'Drums/Old': thuds(1, 10), 'Drums/New': claps(1, 9) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 4).map((each) => `delete Drums/Old/${each}.wav`),
        ...['add Drums', ...anew('Drums', 'Disk/Drums')],
      ],
      ...{ left: [], at: 'Disk/Drums/Old' },
    },
    {
      what: 'has others in it by now in the place of most, and is moved with all that is beside it',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New': claps(1, 20), Loose: thuds(10, 11) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 2).map((each) => `delete Drums/Old/${each}.wav`),
        ...thuds(10, 11).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
        ...['move Drums to Kit', 'read Kit'],
      ],
      ...{ left: [], at: 'Kit/Old' },
    },
    {
      what: 'has more in it by now than it was known by, and is in one with another name since',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New': claps(1, 3), Loose: thuds(10, 18) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(10, 18).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
        ...['add Drums', ...anew('Drums', 'Kit')],
      ],
      ...{ left: [], at: 'Kit/Old' },
    },
    {
      what: 'has a series that has lost four of its files, and nobody looked before it was moved',
      files: { 'Drums/Old': thuds(1, 10), 'Drums/New': claps(1, 9) },
      ...{ first: ['add Drums'], reject: 'Drums/Old/Thud 5.wav', whole: 'series' },
      then: [
        ...thuds(1, 4).map((each) => `delete Drums/Old/${each}.wav`),
        ...anew('Drums', 'Disk/Drums'),
      ],
      ...{ left: [], at: 'Disk/Drums/Old/Thud #' },
    },
    {
      what: 'has a series with other files beside it, which get a folder of their own',
      files: { 'Drums/All': [...claps(1, 8), ...thuds(1, 3)], 'Drums/New': claps(9, 12) },
      ...{ first: ['add Drums'], reject: 'Drums/All/Thud 1.wav', whole: 'series' },
      then: [
        ...claps(1, 8).map((each) => `move Drums/All/${each}.wav to Drums/Claps/${each}.wav`),
        ...['add Drums', ...anew('Drums', 'Disk/Drums')],
      ],
      ...{ left: [], at: 'Disk/Drums/All/Thud #' },
    },
    {
      what: 'has a folder in it that is moved out of it, with all that it was known by',
      files: {
        ...{ 'Drums/Old/Claps': claps(1, 8), 'Drums/Old/Low': thuds(1, 3) },
        'Drums/New': claps(9, 12),
      },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...['move Drums/Old/Claps to Drums/Claps', 'add Drums'],
        ...anew('Drums', 'Disk/Drums'),
      ],
      ...{ left: [], at: 'Disk/Drums/Old' },
    },
    {
      what: 'lies in one that is named in the place of the first, and that is moved then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: ['out Music', 'add Music/Keys', 'move Music to Sounds', 'add Sounds/Keys'],
      ...{ left: ['Thud 3'], at: 'Sounds/Keys/Old' },
    },
    {
      what: 'lies in one that is named in the place of the first, and that gets another name then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: ['add Music/Keys', 'out Music', ...moved('Music/Keys', 'Music/Organ')],
      ...{ left: ['Thud 3'], at: 'Music/Organ/Old' },
    },
    {
      what: 'lies in one that a link brings after the first was taken out, and that is moved then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: ['out Music', 'fetch Music/Keys', ...anew('Music/Keys', 'Music/Organ')],
      ...{ left: ['Thud 3'], at: 'Music/Organ/Old' },
    },
    {
      what: 'lies in one that was named and that is in another one that was, and is moved out of that',
      ...{ files: MUSIC, first: ['add Music', 'add Music/Keys'], reject: 'Music/Keys/Old' },
      then: [...moved('Music/Keys', 'Organ'), 'add Music'],
      ...{ left: thuds(3, 4), at: 'Organ/Old' },
    },
    {
      what: 'is moved after the first was taken out, and one in that is named in its place then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: [...anew('Music', 'Sounds'), 'out Sounds', 'add Sounds/Keys'],
      ...{ left: ['Thud 3'], at: 'Sounds/Keys/Old' },
    },
    {
      what: 'is moved with the first, and one in that is named in its place then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: [...moved('Music', 'Sounds'), 'out Sounds', 'add Sounds/Keys'],
      ...{ left: ['Thud 3'], at: 'Sounds/Keys/Old' },
    },
    {
      what: 'is moved with the first, and the one over that is named in its place then',
      ...{ files: MUSIC, first: ['add Music/Keys'], reject: 'Music/Keys/Old' },
      then: ['move Music to Sounds', 'add Sounds/Keys', 'add Sounds', 'out Sounds/Keys'],
      ...{ left: thuds(3, 4), at: 'Sounds/Keys/Old' },
    },
    {
      what: 'is moved with a file less, so that the library has the first one still, which is away',
      ...{ files: DRUMS, first: ['add Drums'], reject: 'Drums/Old' },
      then: ['move Drums to Kit', 'delete Kit/New/Thud 6.wav', 'add Kit'],
      ...{ left: thuds(4, 5), at: 'Kit/Old' },
    },
    {
      what: 'was named by itself, and is moved with a file less',
      ...{ files: DRUMS, first: ['add Drums'], reject: 'Drums' },
      then: ['move Drums to Work/Drums', 'delete Work/Drums/New/Thud 6.wav', 'add Work/Drums'],
      ...{ left: [], at: 'Work/Drums' },
    },
    {
      what: 'is moved into another one that was named',
      files: { ...DRUMS, 'Music/Pads': thuds(7, 7) },
      ...{ first: ['add Drums', 'add Music'], reject: 'Drums/Old' },
      then: ['move Drums to Music/Drums', 'add Music'],
      ...{ left: thuds(4, 7), at: 'Music/Drums/Old' },
    },
    {
      what: 'is moved into another one that was named, and is called as that is',
      files: { 'Drums/New': thuds(1, 3), 'Keys/New': thuds(4, 6) },
      ...{ first: ['add Drums/New', 'add Keys/New'], reject: 'Drums/New' },
      then: ['move Drums/New to Keys/New/New', 'add Keys/New'],
      ...{ left: thuds(4, 6), at: 'Keys/New/New' },
    },
    {
      what: 'has lost half of what it was known by, and is moved into another one that was named',
      files: { 'Drums/Old': thuds(1, 9), 'Music/Pads': claps(1, 1) },
      ...{ first: ['add Drums', 'add Music'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 5).map((each) => `delete Drums/Old/${each}.wav`),
        ...['move Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: [], at: 'Music/Drums/Old' },
    },
    {
      what: 'is moved into another one that was named, and that is moved as well',
      files: { ...DRUMS, 'Music/Pads': thuds(7, 7) },
      ...{ first: ['add Drums', 'add Music'], reject: 'Drums/Old' },
      then: ['move Drums to Music/Drums', 'add Music', 'out Drums', ...moved('Music', 'Sounds')],
      ...{ left: thuds(4, 7), at: 'Sounds/Drums/Old' },
    },
    {
      what: 'is on a disk that is away for a while, and has a copy on another one',
      files: { 'Disk/Drums/Old': thuds(1, 3), 'Copies/Drums/Old': thuds(1, 3) },
      ...{ first: ['add Disk/Drums'], reject: 'Disk/Drums/Old' },
      then: ['move Disk to Gone', 'add Copies/Drums', 'move Gone to Disk', 'add Disk/Drums'],
      ...{ left: thuds(1, 3), at: 'Disk/Drums/Old' },
    },
  ])('$what', async ({ files, first, reject, whole = 'folder', then, left, at }) => {
    await put(files)
    for (const step of first) await does(step)
    await say(host, { reject: [join(base, reject)], whole, said: 'too soft' })
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    const told = (await rejectedList(host)).filter((line) => line.startsWith('- '))
    expect(told).toEqual([expect.stringContaining(JSON.stringify(join(base, at)))])
  })

  it('leaves in what they allowed in it wherever it goes, also where much was thrown away there before', async () => {
    await put({
      'Drums/All/Old': [...claps(1, 3), ...thuds(1, 3)],
      ...{ 'Drums/All/New': thuds(4, 12), 'Drums/Else': claps(4, 6) },
    })
    await does('add Drums')
    for (const each of claps(1, 3)) await does(`delete Drums/All/Old/${each}.wav`)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/All')], whole: 'folder', said: 'too soft' })
    await say(host, { allow: [join(base, 'Drums/All/Old')] })
    for (const step of anew('Drums', 'Disk/Drums')) await does(step)
    expect(await offered()).toEqual(thuds(1, 3))
    expect((await rejectedList(host)).join('\n')).toContain(
      `, but for ${JSON.stringify(join(base, 'Disk/Drums/All/Old'))}`,
    )
  })

  it('leaves in what comes into one in it that they allowed, also where that was empty when it was moved', async () => {
    await put({ 'Drums/All/Old': thuds(1, 2), 'Drums/All/New': thuds(4, 6) })
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/All')], whole: 'folder', said: 'too soft' })
    await say(host, { allow: [join(base, 'Drums/All/Old')] })
    for (const each of thuds(1, 2)) await does(`delete Drums/All/Old/${each}.wav`)
    for (const step of anew('Drums', 'Disk/Drums')) await does(step)
    await put({ 'Disk/Drums/All/Old': thuds(7, 8) })
    await does('add Disk/Drums')
    expect(await offered()).toEqual(thuds(7, 8))
  })

  it('takes nothing away that was said of another one, whose place it gets', async () => {
    await put({ 'Pots/Old': thuds(1, 2), 'Pans/Old': thuds(3, 4) })
    for (const step of ['add Pots', 'add Pans']) await does(step)
    const both = { 'Pots/Old': 'too soft', 'Pans/Old': 'too loud' }
    for (const [folder, said] of Object.entries(both)) {
      await say(host, { reject: [join(base, folder)], whole: 'folder', said })
    }
    for (const step of ['out Pots', 'move Pots to Gone', ...moved('Pans', 'Pots')]) await does(step)
    expect(await offered()).toEqual([])
    const told = (await rejectedList(host)).join('\n')
    for (const said of Object.values(both)) expect(told).toContain(said)
  })

  it('is kept as it was for as long as that says where it lies and what is in it', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, Loose: thuds(7, 7) })
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    const keep = vi.spyOn(records, 'keep')
    for (const step of ['add Loose', 'add Drums', 'out Loose']) await does(step)
    expect(keep).not.toHaveBeenCalled()
    for (const step of moved('Drums', 'Kit')) await does(step)
    expect(keep).toHaveBeenCalledOnce()
  })

  /** What is told where it is not kept by where it lies now, up to what there is to do. */
  const UNKEPT =
    'What was turned down in a folder could not be kept with the place it has now, so it may come up again: '

  it.each<readonly [how: string, why: string, not: Partial<Records>]>([
    [
      ...(['be read', 'it cannot be opened'] as const),
      { all: () => Promise.reject(new Error('it cannot be opened')) },
    ],
    [
      ...(['be written', 'the disk is full'] as const),
      { keep: () => Promise.reject(new Error('the disk is full')) },
    ],
  ])(
    'keeps no folder from being named or taken out where it cannot %s, which is told',
    async (_, why, not) => {
      const records = memoryRecords()
      const whole = { ...host, records }
      const broken = { ...host, records: { ...records, ...not } }
      host = whole
      await put(DRUMS)
      await does('add Drums')
      await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
      host = broken
      await does('move Drums to Kit')
      const again = `add_sounds with ${JSON.stringify({ folder: join(base, 'Kit') })} keeps it.`
      expect(await does('add Kit')).toContain(`\n${UNKEPT}${why}. Once that is mended, ${again}\n`)
      expect(library.folders().map(({ path }) => path)).toEqual([join(base, 'Kit')])
      // It is known again all the same, by what was kept of it.
      host = whole
      expect(await offered()).toEqual(thuds(4, 6))
      host = broken
      // Nobody can take it out a second time.
      expect(await does('out Kit')).toMatch(new RegExp(` ${UNKEPT}${why}\\.$`))
      expect(library.folders()).toEqual([])
    },
  )

  // What is not kept is lost with the next change, or with the same folder named once more, unless that knows where all
  // of them lay before the first time.
  it.each<Omit<Row, 'whole' | 'at'>>([
    {
      what: 'lies in one that is named in the place of the first, and that is moved then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: ['out Music', 'FAILS add Music/Keys', 'move Music to Sounds', 'add Sounds/Keys'],
      left: ['Thud 3'],
    },
    {
      what: 'lies in one that a link brings after the first was taken out, and that is moved then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: ['out Music', 'FAILS fetch Music/Keys', ...anew('Music/Keys', 'Music/Organ')],
      left: ['Thud 3'],
    },
    {
      what: 'is moved out of one that was named as well, which is not looked through before',
      ...{ files: MUSIC, first: ['add Music', 'add Music/Keys'], reject: 'Music/Keys/Old' },
      then: ['move Music/Keys to Organ', 'FAILS add Organ', 'add Music'],
      left: thuds(3, 4),
    },
    {
      what: 'is moved out of one that was named as well, and cannot be written the second time either',
      ...{ files: MUSIC, first: ['add Music', 'add Music/Keys'], reject: 'Music/Keys/Old' },
      then: ['move Music/Keys to Organ', 'FAILS FAILS add Organ', 'add Music'],
      left: thuds(3, 4),
    },
    {
      what: 'is moved after the first was taken out, and one in that is named in its place then',
      ...{ files: MUSIC, first: ['add Music'], reject: 'Music/Keys/Old' },
      then: [
        'out Music',
        'move Music to Sounds',
        'FAILS add Sounds',
        'out Sounds',
        'add Sounds/Keys',
      ],
      left: ['Thud 3'],
    },
  ])(
    'is kept by the call that is told where it could not be written: $what',
    async ({ files, first, reject, then, left }) => {
      const records = memoryRecords()
      host = { ...host, records }
      await put(files)
      for (const step of first) await does(step)
      await say(host, { reject: [join(base, reject)], whole: 'folder', said: 'too soft' })
      const keep = vi.spyOn(records, 'keep')
      for (const step of then) {
        const [its = '', ...fails] = step.split('FAILS ').reverse()
        fails.forEach(() => keep.mockRejectedValueOnce(new Error('the disk is full')))
        let text = await does(its)
        for (let left = fails.length; left > 0; left -= 1) {
          const [, call = ''] =
            /the disk is full\. Once .*? add_sounds with (\{.*?\}) keeps it/.exec(text) ?? []
          text = await answerOf(addSounds, JSON.parse(call) as JsonObject, host)
        }
        expect(text).not.toContain('could not be kept')
      }
      expect(await offered()).toEqual(left)
    },
  )

  it('goes by where the folders lie now again once it could be kept', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, Kit: thuds(7, 8) })
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    vi.spyOn(records, 'all').mockRejectedValueOnce(new Error('it cannot be opened'))
    expect(await does('add Kit')).toContain('could not be kept')
    expect(await does('add Kit')).not.toContain('could not be kept')
    // What comes into a folder that was there all the time is only like it.
    await does('out Drums')
    await put({ 'Kit/Old': thuds(1, 3) })
    for (const step of ['add Kit', 'add Drums']) await does(step)
    expect((await rejectedList(host)).join()).toContain(`"${join(base, 'Drums/Old')}"`)
  })

  it('is no reason to say so where nothing was rejected in one, whatever cannot be done', async () => {
    const alone = (): Promise<never> => Promise.reject(new Error('it is locked'))
    host = { ...host, records: { ...memoryRecords(), alone } }
    await put(DRUMS)
    for (const step of ['add Drums', 'out Drums']) {
      expect(await does(step)).not.toContain('could not be kept')
    }
    expect(library.folders()).toEqual([])
  })

  it('is another one once it gets another place in the one that was named', async () => {
    await put(DRUMS)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    await does('move Drums/Old to Drums/Loud/Old')
    await does('add Drums')
    expect(await offered()).toEqual(thuds(1, 6))
  })
})

describe('a folder that they turned down but for something in it', () => {
  const PACK: Files = { 'Music/Drums': thuds(1, 3), 'Music/Keys': thuds(4, 6) }
  /** The rest of it is thrown away, and with it the folder that was named. */
  const THROWN = 'move Music to Bin'

  it.each<
    Omit<Row, 'first' | 'reject' | 'whole'> & { readonly allow?: string; readonly but: string }
  >([
    {
      what: 'the good folder is moved out of it, and the rest is thrown away',
      files: PACK,
      then: ['move Music/Drums to Samples/Drums', THROWN, 'add Samples/Drums'],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'all of it is taken out, and the good folder is moved and named alone',
      files: PACK,
      then: ['out Music', ...moved('Music/Drums', 'Samples/Drums')],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'the good folder is named in its place, and is moved then',
      files: PACK,
      then: ['out Music', 'add Music/Drums', ...moved('Music/Drums', 'Samples/Drums')],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Samples/Drums' },
    },
    {
      what: 'the good folder is named in its place, and is taken out and has another name then',
      files: PACK,
      then: ['out Music', 'add Music/Drums', ...anew('Music/Drums', 'Samples/Beats')],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Samples/Beats' },
    },
    {
      what: 'a good sound gets a folder of its own, and others come into that',
      files: { ...PACK, Loose: thuds(7, 7) },
      allow: 'Music/Drums/Thud 1.wav',
      then: [
        ...['out Music', 'move Music/Drums/Thud 1.wav to Good/Thud 1.wav', 'add Good'],
        ...['move Loose/Thud 7.wav to Good/Thud 7.wav', 'add Good'],
      ],
      ...{ left: ['Thud 1', 'Thud 7'], at: 'Music', but: 'Thud 1' },
    },
    {
      what: 'a good series gets a folder of its own, and others come into that',
      files: { ...PACK, 'Music/Claps': claps(1, 2), Loose: ['Thud Own'] },
      allow: 'Music/Drums/Thud #',
      then: [
        ...['move Music/Drums to Good', THROWN, 'add Good'],
        ...['move Loose/Thud Own.wav to Good/Thud Own.wav', 'add Good'],
      ],
      ...{ left: [...thuds(1, 3), 'Thud Own'], at: 'Music', but: 'Music/Drums/Thud #' },
    },
    {
      what: 'the good folder gets the rest in it, and the name of the first',
      files: PACK,
      then: [
        ...['out Music', 'move Music/Keys to Music/Drums/Keys', 'add Music/Drums'],
        ...moved('Music/Drums', 'Samples/Music'),
      ],
      ...{ left: thuds(1, 6), at: 'Music', but: 'Samples/Music' },
    },
    {
      what: 'the same, where the good folder is known by none of the rest that is in it',
      files: { 'Music/Drums': thuds(1, 8), 'Music/Keys': thuds(90, 92) },
      then: [
        ...['out Music', 'move Music/Keys to Music/Drums/Keys', 'add Music/Drums'],
        ...moved('Music/Drums', 'Samples/Music'),
      ],
      ...{ left: [...thuds(1, 8), ...thuds(90, 92)], at: 'Music', but: 'Samples/Music' },
    },
    {
      what: 'the good folder gets the place of the first',
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', 'move Music/Drums to Drums', THROWN],
        ...moved('Drums', 'Music'),
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music' },
    },
    {
      what: 'all of it has another name, with more in the good folder than it is known by',
      files: { 'Music/Drums': thuds(1, 9), 'Music/Keys': thuds(10, 12) },
      then: anew('Music', 'Sounds'),
      ...{ left: [...thuds(1, 9)].sort(), at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the good folder is named in its place and taken out, and then all of it is named elsewhere',
      files: PACK,
      then: ['out Music', 'add Music/Drums', 'out Music/Drums', ...moved('Music', 'All/Pack')],
      ...{ left: thuds(1, 3), at: 'All/Pack', but: 'All/Pack/Drums' },
    },
    {
      what: 'the same, with more in the good folder than it is known by',
      files: { 'Music/Drums': thuds(1, 9), 'Music/Keys': thuds(10, 12) },
      then: ['out Music', 'add Music/Drums', 'out Music/Drums', ...moved('Music', 'All/Pack')],
      ...{ left: [...thuds(1, 9)].sort(), at: 'All/Pack', but: 'All/Pack/Drums' },
    },
    {
      what: 'the good folder is taken out and gets another name in it, so that it is another one',
      files: { 'Music/Drums': thuds(1, 9), 'Music/Keys': thuds(10, 12) },
      then: [
        ...['out Music', 'add Music/Drums', 'out Music/Drums'],
        ...['move Music/Drums to Music/Beats', 'add Music'],
      ],
      ...{ left: [], at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'the folder of a good series is named in its place, and has another name then',
      files: { 'Music/Drums': [...claps(1, 8), ...thuds(1, 3)], 'Music/Keys': thuds(4, 6) },
      allow: 'Music/Drums/Clap #',
      then: ['out Music', 'add Music/Drums', ...anew('Music/Drums', 'Beats')],
      ...{ left: [], at: 'Beats', but: 'Beats/Clap #' },
    },
    {
      what: 'the folder around the good one is moved and named alone',
      files: {
        ...{ 'Music/Drums/Kicks': thuds(1, 3), 'Music/Drums/Snares': thuds(4, 6) },
        'Music/Keys': thuds(7, 9),
      },
      allow: 'Music/Drums/Kicks',
      then: ['out Music', ...moved('Music/Drums', 'Samples/Drums')],
      ...{ left: thuds(1, 3), at: 'Samples/Drums', but: 'Samples/Drums/Kicks' },
    },
    {
      what: 'the folder of a good series is moved, and is named alone by another name',
      files: { 'Music/Drums': [...claps(1, 3), ...thuds(1, 2)], 'Music/Keys': claps(4, 6) },
      allow: 'Music/Drums/Thud #',
      then: ['out Music', ...moved('Music/Drums', 'Samples/Beats')],
      ...{ left: thuds(1, 2), at: 'Samples/Beats', but: 'Samples/Beats/Thud #' },
    },
    {
      what: 'the good folder has another name in it, so that it is another one, and all of it is moved',
      files: PACK,
      then: ['out Music', 'move Music/Drums to Music/Beats', ...moved('Music', 'All/Music')],
      ...{ left: [], at: 'All/Music', but: 'All/Music/Drums' },
    },
    {
      what: 'the good folder is named elsewhere, and the rest is moved as well',
      files: PACK,
      then: [
        ...['out Music', 'move Music/Drums to Good/Old/Kit/Drums', 'add Good'],
        ...moved('Music', 'All/Music'),
      ],
      ...{ left: thuds(1, 3), at: 'All/Music', but: 'All/Music/Drums' },
    },
    {
      what: 'the good folder is named in its place and moved, and the rest is moved after that',
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', ...anew('Music/Drums', 'Samples/Drums')],
        ...moved('Music', 'All/Music'),
      ],
      ...{ left: thuds(1, 3), at: 'All/Music', but: 'Samples/Drums' },
    },
    {
      what: 'the good folder has another name by itself, the rest is moved, and both are found at once',
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', 'move Music/Drums to Music/Beats', 'read Music/Beats'],
        ...['move Music/Keys to Sounds/Keys', 'read Sounds'],
      ],
      ...{ left: thuds(1, 3), at: 'Sounds', but: 'Music/Beats' },
    },
    {
      what: 'the good folder comes to where the rest lay for a while before',
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', 'move Music/Keys to Beats/Keys', 'read Beats'],
        ...['move Beats/Keys to Bin', 'move Music/Drums to Beats/Toms', 'read Beats'],
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Beats' },
    },
    {
      what: 'some of the good sounds lie in another folder of that name, and all of it is moved',
      files: PACK,
      then: [
        ...['out Music', 'move Music/Drums/Thud 2.wav to Music/Old/Drums/Thud 2.wav'],
        'move Music/Drums/Thud 3.wav to Music/Old/Drums/Thud 3.wav',
        ...moved('Music', 'All/Music'),
      ],
      ...{ left: ['Thud 1'], at: 'All/Music', but: 'All/Music/Drums' },
    },
    {
      what: 'all of it comes into a folder where the good one lay for a while before',
      files: PACK,
      then: [
        ...['move Music/Drums to Sounds/Drums', 'add Sounds'],
        ...['move Sounds/Drums to Music/Drums', 'add Sounds', 'add Music', 'out Music'],
        ...['move Music/Drums to Sounds/Old/Drums', 'move Music/Keys to Sounds/Keys'],
        'add Sounds',
      ],
      ...{ left: thuds(1, 3), at: 'Sounds', but: 'Sounds/Old/Drums' },
    },
    {
      what: 'the good folder gets the rest in it, and is moved and named alone',
      files: PACK,
      then: [
        ...['out Music', 'move Music/Keys to Music/Drums/Keys'],
        ...moved('Music/Drums', 'Samples/Drums'),
      ],
      ...{ left: thuds(1, 6), at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'a rejected folder called like the good one, with one sound of that, is named alone',
      files: { 'Music/Old/Kicks': thuds(1, 3), 'Music/New/Kicks': ['Thud 1', ...thuds(4, 5)] },
      allow: 'Music/Old/Kicks',
      then: ['out Music', ...moved('Music/New', 'Samples/New')],
      ...{ left: [], at: 'Samples/New', but: 'Samples/New/Old/Kicks' },
    },
  ])('$what', async ({ files, allow = 'Music/Drums', then, left, at, but }) => {
    await put(files)
    await does('add Music')
    const [all, good] = ['Music', allow].map((path) => join(base, path))
    await say(host, { reject: [all], whole: 'folder', said: 'like a toy', allow: [good] })
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    const [told] = (await rejectedList(host)).filter((line) => line.startsWith('- '))
    const said = told.replaceAll(`${base}/`, '')
    expect(said).toContain(`- "${at}" with all that lies in it: "like a toy"`)
    expect(said).toMatch(new RegExp(`, but for (lib:\\w+ )?.*"${but}"\\)?$`))
  })
})
