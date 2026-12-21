// What a person rejected in a folder of their library, while they put their disk
// in order: a folder is moved, taken out and named again, or another one is named
// in its place, one after the other, and files are thrown away. It stays out for
// as long as that is the same folder, and nothing else goes with it.

import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import {
  answerOf,
  asKeptBefore,
  type Said,
  say,
  searched,
} from '../../headless/__tests__/rejections-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf } from '../../headless/__tests__/tools-support'
import { inline } from '../../headless/jobs'
import { addSounds } from '../../headless/tools/add-sounds'
import { fetchSounds } from '../../headless/tools/fetch-sounds'
import { type ToolHost } from '../../headless/tools/host'
import { memoryRecords, type Records } from '../../headless/tools/records'
import { rejectedIn } from '../../headless/tools/rejections-kept'
import { folderAt, rootsOf } from '../../headless/tools/roots'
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
 * program that writes nothing anew of what was rejected. `allow` and `reject`
 * are what they say of a folder, or of something in one. It gives what the tool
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
  if (what === 'allow') return say(host, { allow: [at] })
  if (what === 'reject') return say(host, { reject: [at], whole: 'folder', said: 'too loud' })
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

/** All that is on the disk, by the folders that it lies in: what is offered there, and what is out. Of two copies one can be out. */
async function byFolders(): Promise<Readonly<Record<'on' | 'out', Record<string, string[]>>>> {
  const [rejected, roots] = [await rejectedIn(host), rootsOf(library)]
  const { hits } = await library.search({ limit: Infinity })
  const all: Record<'on' | 'out', Record<string, string[]>> = { on: {}, out: {} }
  for (const { entry } of hits) {
    const left = rejected.by(entry) ? [] : rejected.left(entry).places
    for (const place of entry.places.filter(({ away }) => !away)) {
      const isOn = left.some(({ folder, path }) => folder === place.folder && path === place.path)
      const at = folderAt(roots, place).slice(base.length + 1)
      ;(all[isOn ? 'on' : 'out'][at] ??= []).push(basename(place.path, '.wav'))
    }
  }
  return all
}

/** The folders in which something is offered. */
const foldersOffered = async (): Promise<readonly string[]> =>
  Object.keys((await byFolders()).on).sort()

/** Keeps all that is rejected in a folder as an earlier live-mix did. */
async function keptByEarlier(): Promise<void> {
  const { records } = host
  for (const { name, record } of (await records?.all('rejections')) ?? []) {
    await records?.keep('rejections', name, asKeptBefore(record))
  }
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

/** One that is put among other sounds of theirs, which nobody rejected: under another folder, or poured into it. */
const PUT_AWAY: readonly Row[] = [
  {
    what: 'is put into a larger one, which is named then',
    files: { 'Packs/Acid': thuds(1, 8), 'Music/Pads': thuds(90, 99) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['move Packs/Acid to Music/Old acid', 'add Music'],
    ...{ left: thuds(90, 99), at: 'Music/Old acid' },
  },
  {
    what: 'is taken out, and put into a larger one that is named then',
    files: { 'Packs/Acid': thuds(1, 8), 'Music/Pads': thuds(90, 99) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['out Packs/Acid', 'move Packs/Acid to Music/Old acid', 'add Music'],
    ...{ left: thuds(90, 99), at: 'Music/Old acid' },
  },
  {
    what: 'the same, where the others come first in the library',
    files: { 'Packs/Acid': thuds(90, 97), 'Music/Pads': thuds(10, 19) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['out Packs/Acid', 'move Packs/Acid to Music/Old acid', 'add Music'],
    ...{ left: thuds(10, 19), at: 'Music/Old acid' },
  },
  {
    what: 'the same, where it keeps its name',
    files: { 'Packs/Acid': thuds(90, 97), 'Music/Pads': thuds(10, 19) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['out Packs/Acid', 'move Packs/Acid to Music/Acid', 'add Music'],
    ...{ left: thuds(10, 19), at: 'Music/Acid' },
  },
  {
    what: 'is put into a larger one of its own name',
    files: { 'Downloads/Samples': thuds(1, 8), 'Music/Samples/Pads': thuds(90, 99) },
    ...{ first: ['add Downloads/Samples'], reject: 'Downloads/Samples' },
    then: ['move Downloads/Samples to Music/Samples/Old/Acid', 'add Music/Samples'],
    ...{ left: thuds(90, 99), at: 'Music/Samples/Old/Acid' },
  },
  {
    what: 'is put into a larger one of its own name, where the others come first',
    files: { 'Downloads/Samples': thuds(90, 97), 'Music/Samples/Pads': thuds(10, 19) },
    ...{ first: ['add Downloads/Samples'], reject: 'Downloads/Samples' },
    then: [
      'out Downloads/Samples',
      'move Downloads/Samples to Music/Samples/Old',
      'add Music/Samples',
    ],
    ...{ left: thuds(10, 19), at: 'Music/Samples/Old' },
  },
  {
    what: 'has folders in it, and is put into a larger one with others in it',
    files: {
      ...{ 'Packs/Acid/Low': thuds(1, 9), 'Packs/Acid/High': thuds(10, 12) },
      'Music/Pads': thuds(80, 99),
    },
    ...{ first: ['add Packs'], reject: 'Packs/Acid' },
    then: ['out Packs', 'move Packs/Acid to Music/Old/Acid works', 'add Music'],
    ...{ left: thuds(80, 99), at: 'Music/Old/Acid works' },
  },
  {
    what: 'is put into a larger one, and one in it is named there first',
    files: {
      ...{ 'Packs/Acid/Low': thuds(1, 2), 'Packs/Acid/High': thuds(3, 6) },
      'Music/Pads': thuds(90, 99),
    },
    ...{ first: ['add Packs/Acid', 'add Music'], reject: 'Packs/Acid' },
    then: [
      ...['out Packs/Acid', 'move Packs/Acid to Music/Kit'],
      ...['add Music/Kit/High', 'add Music'],
    ],
    ...{ left: thuds(90, 99), at: 'Music/Kit' },
  },
  {
    what: 'gets another name in it for what it had, and is put into a larger one',
    files: { 'Packs/Acid/Low': thuds(1, 3), 'Music/Pads': thuds(90, 99) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['out Packs/Acid', 'move Packs/Acid/Low to Music/Acid/Kicks', 'add Music'],
    ...{ left: thuds(90, 99), at: 'Music/Acid' },
  },
  {
    what: 'is put into a larger one with its name, where another one has just the same sounds',
    files: {
      ...{ 'Packs/Acid': thuds(1, 3), 'Music/Aces': thuds(1, 3) },
      'Music/Pads': thuds(90, 99),
    },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: ['out Packs/Acid', 'move Packs/Acid to Music/Acid', 'add Music'],
    ...{ left: [...thuds(1, 3), ...thuds(90, 99)], at: 'Music/Acid' },
  },
  ...(['first', 'then', 'only'] as const).map((when): Row => {
    const steps = {
      first: ['move Drums to Music/Drums', 'out Drums', 'add Music'],
      then: ['out Drums', 'move Drums to Music/Drums', 'add Music'],
      only: ['out Drums', 'move Drums to Music/Drums', 'add Music'],
    }
    return {
      what: {
        first:
          'is moved into another one that was named, and the first is taken out before that is looked through',
        then: 'is taken out, and moved into another one that was named',
        only: 'is taken out, and moved into another one that nobody has named before',
      }[when],
      files: { ...DRUMS, 'Music/Pads': thuds(7, 7) },
      first: when === 'only' ? ['add Drums'] : ['add Drums', 'add Music'],
      ...{ reject: 'Drums/Old', then: steps[when] },
      ...{ left: thuds(4, 7), at: 'Music/Drums/Old' },
    }
  }),
  ...['Music/All', 'Music/Acid'].map((other): Row => ({
    what: `is poured into a larger one, ${other}, so that it is no folder any more`,
    files: { 'Packs/Acid': thuds(1, 3), [other]: thuds(20, 22) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: [
      'out Packs/Acid',
      ...thuds(1, 3).map((each) => `move Packs/Acid/${each}.wav to ${other}/${each}.wav`),
      'add Music',
    ],
    ...{ left: [...thuds(1, 3), ...thuds(20, 22)].sort(), at: 'Packs/Acid' },
  })),
  {
    what: 'is poured into a larger one without being taken out, so that the library takes it for that',
    files: { 'Packs/Acid': thuds(1, 9), Music: thuds(20, 28) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: [
      ...thuds(1, 9).map((each) => `move Packs/Acid/${each}.wav to Music/${each}.wav`),
      ...['move Packs to Bin', 'add Music'],
    ],
    ...{ left: [...thuds(1, 9), ...thuds(20, 28)].sort(), at: 'Packs/Acid' },
  },
  {
    what: 'is taken apart, and most of it is poured into a larger one',
    files: { 'Packs/Acid': thuds(1, 3), 'Music/Pads': thuds(90, 99) },
    ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
    then: [
      ...['out Packs/Acid', 'move Packs/Acid/Thud 1.wav to Music/One/Thud 1.wav'],
      ...thuds(2, 3).map((each) => `move Packs/Acid/${each}.wav to Music/Pads/${each}.wav`),
      'add Music',
    ],
    ...{ left: [...thuds(1, 3), ...thuds(90, 99)], at: 'Packs/Acid' },
  },
  {
    what: 'lies in one that is poured into a larger one, folder by folder',
    files: {
      ...{ 'Packs/Acid': thuds(1, 9), 'Packs/Keys': thuds(10, 12) },
      ...{ 'Music/Acid': thuds(20, 29), 'Music/Keys': thuds(30, 35) },
    },
    ...{ first: ['add Packs'], reject: 'Packs/Acid' },
    then: [
      ...thuds(1, 9).map((each) => `move Packs/Acid/${each}.wav to Music/Acid/${each}.wav`),
      ...thuds(10, 12).map((each) => `move Packs/Keys/${each}.wav to Music/Keys/${each}.wav`),
      ...['move Packs to Bin', 'add Music'],
    ],
    ...{ left: [...thuds(1, 12), ...thuds(20, 35)].sort(), at: 'Packs/Acid' },
  },
]

describe('a folder that a person rejected', () => {
  it.each<Row>([
    {
      what: 'was named by itself, and has another name once it is named again',
      ...{ files: KETTLE, first: ['add Kettle'], reject: 'Kettle' },
      ...{ then: anew('Kettle', 'Pots'), left: [], at: 'Pots' },
    },
    {
      what: 'was named by itself, and has another name with others for all that is in it',
      files: { 'Kettle/Low': thuds(1, 2), 'Kettle/High': thuds(3, 4) },
      ...{ first: ['add Kettle'], reject: 'Kettle' },
      then: [
        ...['out Kettle', 'move Kettle/Low to Pots/One', 'move Kettle/High to Pots/Two'],
        'add Pots',
      ],
      ...{ left: [], at: 'Pots' },
    },
    {
      what: 'was named by itself, and has another name and less of what was the most in it',
      files: { 'Kettle/Low': thuds(1, 9), 'Kettle/High': thuds(20, 22) },
      ...{ first: ['add Kettle'], reject: 'Kettle' },
      then: [
        ...thuds(1, 9).map((each) => `delete Kettle/Low/${each}.wav`),
        ...anew('Kettle', 'Pots'),
      ],
      ...{ left: [], at: 'Pots/High' },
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
      what: 'has a series right in it, which is put into another one in it',
      files: { Drums: [...claps(1, 2), ...thuds(1, 3)], 'Drums/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: 'Drums/Thud 1.wav', whole: 'series' },
      then: [
        ...thuds(1, 3).map((each) => `move Drums/${each}.wav to Drums/Low/${each}.wav`),
        'add Drums',
      ],
      ...{ left: thuds(4, 6), at: 'Drums/Low/Thud #' },
    },
    {
      what: 'has an accent in its name, and is moved to a disk that writes that in the other way',
      files: { [`Drums/${KOEDER}`]: thuds(1, 3), 'Drums/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: `Drums/${KOEDER}` },
      then: [
        ...['out Drums', `move Drums/${KOEDER} to Disk/Drums/${KOEDER.normalize('NFD')}`],
        ...['move Drums/New to Disk/Drums/New', 'add Disk/Drums'],
      ],
      ...{ left: thuds(4, 6), at: `Disk/Drums/${KOEDER.normalize('NFD')}` },
    },
    ...['Drums/Loud/Old', 'Drums/Soft', 'Drums/New/Old'].map((there): Row => ({
      what: `goes to ${there} in the one that was named`,
      ...{ files: DRUMS, first: ['add Drums'], reject: 'Drums/Old' },
      then: [`move Drums/Old to ${there}`, 'add Drums'],
      ...{ left: thuds(4, 6), at: there },
    })),
    {
      what: 'is emptied into the one that it lies in, which was not rejected',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New': thuds(4, 5) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 3).map((each) => `move Drums/Old/${each}.wav to Drums/${each}.wav`),
        'add Drums',
      ],
      ...{ left: thuds(1, 5), at: 'Drums/Old' },
    },
    {
      what: 'gets another name in the one that was named, which is taken out and moved after that',
      ...{ files: DRUMS, first: ['add Drums'], reject: 'Drums/Old' },
      then: ['move Drums/Old to Drums/Soft', ...anew('Drums', 'Kit')],
      ...{ left: thuds(4, 6), at: 'Kit/Soft' },
    },
    {
      what: 'lies beside one whose name begins with all of its own, and is moved',
      files: { 'Music/Kit': thuds(1, 3), 'Music/Kit 2': thuds(10, 19) },
      ...{ first: ['add Music'], reject: 'Music/Kit', then: anew('Music', 'Sounds') },
      ...{ left: thuds(10, 19), at: 'Sounds/Kit' },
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
        Loose: thuds(10, 11),
      },
      first: [
        'add Drums',
        ...claps(1, 9).map((each) => `delete Drums/Old/${each}.wav`),
        'add Drums',
      ],
      reject: 'Drums/Old',
      then: [
        ...thuds(10, 11).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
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
      what: 'has nothing but others in it by now, and is moved with all that is beside it',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New': claps(1, 30), Loose: thuds(10, 12) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 3).map((each) => `delete Drums/Old/${each}.wav`),
        ...thuds(10, 12).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
        ...moved('Drums', 'Kit'),
      ],
      ...{ left: [], at: 'Kit/Old' },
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
      what: 'has a series right in it that is put into the one over it',
      files: { 'Drums/Old': [...claps(1, 2), ...thuds(1, 3)], 'Drums/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: 'Drums/Old/Thud 1.wav', whole: 'series' },
      then: [
        ...thuds(1, 3).map((each) => `move Drums/Old/${each}.wav to Drums/${each}.wav`),
        'add Drums',
      ],
      ...{ left: thuds(4, 6), at: 'Drums/Thud #' },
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
    ...['Kit/Old', 'Kit/Pots'].map((there): Row => ({
      what: `has lost half of it while nobody sees it, and is ${there} once it is named again`,
      files: { 'Drums/Old': thuds(1, 8) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...['out Drums', ...thuds(5, 8).map((each) => `delete Drums/Old/${each}.wav`)],
        ...[`move Drums/Old to ${there}`, 'add Kit'],
      ],
      ...(there === 'Kit/Old' ? { left: [], at: there } : { left: thuds(1, 4), at: 'Drums/Old' }),
    })),
    {
      what: 'has most of it from the folder beside it, loses all else, and gets another name',
      files: { 'Drums/Loose': thuds(1, 6), 'Drums/Old': thuds(7, 10) },
      first: [
        'add Drums',
        ...thuds(1, 6).map((each) => `move Drums/Loose/${each}.wav to Drums/Old/${each}.wav`),
        'add Drums',
      ],
      reject: 'Drums/Old',
      then: [
        ...['out Drums', ...thuds(7, 10).map((each) => `delete Drums/Old/${each}.wav`)],
        ...['move Drums/Old to Kit/Pots', 'add Kit'],
      ],
      ...{ left: [], at: 'Kit/Pots' },
    },
    {
      what: 'has most of it copied into a folder of theirs, and gets another name',
      files: { 'Packs/Acid': thuds(1, 10), 'Mine/Good': thuds(1, 6) },
      ...{ first: ['add Packs', 'add Mine'], reject: 'Packs/Acid' },
      then: ['out Packs', 'move Packs/Acid to Kit/Sour', 'add Kit'],
      ...{ left: thuds(1, 6), at: 'Kit/Sour' },
    },
    {
      what: 'has most of it in one with other names, and among many others in one that is called as it was',
      files: {
        ...{ 'Drums/Old': thuds(1, 5), 'Drums/New': thuds(6, 8), 'Kit/Low': thuds(1, 5) },
        'Box/Old': [...thuds(1, 5), ...thuds(20, 29)],
      },
      ...{ first: ['add Drums'], reject: 'Drums' },
      then: ['out Drums', 'add Box', 'add Kit'],
      ...{ left: [...thuds(1, 5), ...thuds(20, 29)].sort(), at: 'Kit/Low' },
    },
    {
      what: 'has most of it elsewhere once somebody has looked where it was, and the rest comes back to that',
      files: { 'Music/Drums': thuds(1, 8), 'Music/Keys': claps(1, 1) },
      ...{ first: ['add Music'], reject: 'Music/Drums' },
      then: [
        'out Music',
        ...thuds(1, 5).map((each) => `move Music/Drums/${each}.wav to Kit/Drums/${each}.wav`),
        ...['move Music/Drums to Else/Drums', 'add Music', 'add Kit'],
        ...['move Else/Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: thuds(6, 8), at: 'Kit/Drums' },
    },
    {
      what: 'is moved into another one that was named, and that is moved as well',
      files: { ...DRUMS, 'Music/Pads': thuds(7, 7) },
      ...{ first: ['add Drums', 'add Music'], reject: 'Drums/Old' },
      then: ['move Drums to Music/Drums', 'add Music', 'out Drums', ...moved('Music', 'Sounds')],
      ...{ left: thuds(4, 7), at: 'Sounds/Drums/Old' },
    },
    {
      what: 'lies in one folder as a whole then, and a part of it by itself in one that was named first',
      files: {
        ...{ 'Drums/New': thuds(1, 3), 'Music/Kit/New': thuds(1, 3) },
        'Toms/New': thuds(1, 3),
      },
      ...{ first: ['add Drums'], reject: 'Drums' },
      then: ['out Drums', 'read Toms/New', 'read Music'],
      ...{ left: thuds(1, 3), at: 'Music/Kit' },
    },
    {
      what: 'is out of the library for a while, in which another one is taken out as well',
      files: { 'Packs/Acid': thuds(1, 4), 'Music/Acid': thuds(1, 3), Loose: thuds(90, 90) },
      ...{ first: ['add Packs/Acid', 'add Music/Acid', 'add Loose'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'out Loose', 'add Packs/Acid'],
      ...{ left: thuds(1, 3), at: 'Packs/Acid' },
    },
    ...PUT_AWAY,
    {
      what: 'is on a disk that is away for a while, and has a copy on another one',
      files: { 'Disk/Drums/Old': thuds(1, 3), 'Copies/Drums/Old': thuds(1, 3) },
      ...{ first: ['add Disk/Drums'], reject: 'Disk/Drums/Old' },
      then: ['move Disk to Gone', 'add Copies/Drums', 'move Gone to Disk', 'add Disk/Drums'],
      ...{ left: thuds(1, 3), at: 'Disk/Drums/Old' },
    },
    {
      what: 'is split up, and most of it comes into another one then, where it is less than half',
      files: {
        ...{ 'Drums/Old': thuds(1, 9), 'Drums/New': claps(1, 1), Keys: claps(2, 3) },
        ...{ Pads: claps(4, 4), Loose: thuds(20, 21) },
      },
      ...{ first: ['add Drums', 'add Keys', 'add Pads'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 5).map((each) => `move Drums/Old/${each}.wav to Keys/Old/${each}.wav`),
        ...thuds(6, 9).map((each) => `move Drums/Old/${each}.wav to Keys/Else/${each}.wav`),
        ...['add Keys', 'add Drums', 'out Pads'],
        ...thuds(1, 5).map((each) => `move Keys/Old/${each}.wav to Keys/Else/${each}.wav`),
        ...thuds(20, 21).map((each) => `move Loose/${each}.wav to Keys/Else/${each}.wav`),
        'add Keys',
      ],
      ...{ left: [...thuds(1, 9), ...thuds(20, 21)].sort(), at: 'Keys/Old' },
    },
    {
      what: 'gets another name in one that is moved, and a copy that has its name was there all the time',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New': claps(1, 30), 'Copies/Old': thuds(1, 3) },
      ...{ first: ['add Drums', 'add Copies'], reject: 'Drums/Old' },
      then: ['move Drums/Old to Drums/Else', ...moved('Drums', 'Kit')],
      ...{ left: thuds(1, 3), at: 'Kit/Else' },
    },
    ...(['Old', 'Good'] as const).map((name): Row => {
      const isAlike = name === 'Old' ? 'called as it is' : 'with another name'
      return {
        what: `is out of sight, and others lie where a copy ${isAlike} was thrown away`,
        files: {
          ...{ 'Packs/Old': thuds(1, 3), 'Packs/New': thuds(4, 6), Loose: thuds(7, 8) },
          [`Mine/${name}`]: thuds(1, 3),
        },
        ...{ first: ['add Packs', 'add Mine'], reject: 'Packs/Old' },
        then: [
          ...[`move Mine/${name} to Bin/Old`, `move Loose to Mine/${name}`, 'add Mine'],
          'out Packs',
        ],
        ...{ left: thuds(7, 8), at: 'Packs/Old' },
      }
    }),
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

  it('is allowed by the place that it has now, with nothing said of the one that it had', async () => {
    await put(DRUMS)
    const steps = ['add Drums', 'reject Drums/Old', 'move Drums/Old to Drums/Else', 'read Drums']
    for (const step of steps) await does(step)
    const text = await does('allow Drums/Else')
    expect(text.split('\n')).toEqual([expect.stringContaining(join(base, 'Drums/Else'))])
    expect(await offered()).toEqual(thuds(1, 6))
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
    const [all, locked] = [vi.spyOn(records, 'all'), new Error('it cannot be opened')]
    all.mockRejectedValueOnce(locked).mockRejectedValueOnce(locked)
    expect(await does('add Kit')).toContain('could not be kept')
    expect(await does('add Kit')).not.toContain('could not be kept')
    // What is new in a folder that was there all the time is taken for it.
    await does('out Drums')
    await put({ 'Kit/Old': thuds(1, 3) })
    await comesTo([
      [['add Kit'], ['Kit'], 'Kit/Old'],
      [['add Drums'], ['Drums/New', 'Kit'], 'Drums/Old', 'Kit/Old'],
    ])
  })

  it('stays where it was kept for as long as nobody can tell what is new in the library', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, Kit: thuds(7, 8) })
    for (const step of ['add Drums', 'add Kit', 'reject Drums/Old', 'out Drums']) await does(step)
    await put({ 'Kit/Old': thuds(1, 3) })
    vi.spyOn(records, 'all').mockRejectedValueOnce(new Error('it cannot be opened'))
    await comesTo([
      [['add Kit'], ['Kit'], 'Kit/Old'],
      [['add Drums'], ['Drums/New', 'Kit', 'Kit/Old'], 'Drums/Old'],
    ])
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
})

/** What is told of each rejection. */
const told = async (): Promise<readonly string[]> =>
  (await rejectedList(host)).filter((line) => line.startsWith('- '))
const aboutAt = (path: string): unknown =>
  expect.stringContaining(`- ${JSON.stringify(join(base, path))} `)
/** The same, where nothing in it was allowed. */
const aboutAlone = (path: string): unknown =>
  expect.stringMatching(new RegExp(`^- ${JSON.stringify(join(base, path))},? .*, on [\\d-]+$`))

/** What is done, the folders on offer after that, and where each that is rejected is told to lie. */
type Then = readonly [steps: readonly string[], on: readonly string[], ...at: readonly string[]]

async function comesTo(then: readonly Then[]): Promise<void> {
  const [came, wanted]: [unknown[], unknown[]] = [[], []]
  for (const [steps, on, ...at] of then) {
    for (const step of steps) await does(step)
    came.push([steps, await foldersOffered(), [...(await told())].sort()])
    wanted.push([steps, on, at.map((path) => aboutAlone(path))])
  }
  expect(came).toEqual(wanted)
}

// How many sounds a folder had, and the way to each that is kept, are kept since there was a folder which took a larger
// one along. Of eight that were kept before that nobody knows whether they were all.
describe('a folder that was rejected before it was kept how many sounds it had', () => {
  it.each<Omit<Row, 'whole'>>([
    {
      what: 'is moved with all that is beside it',
      files: { 'Drums/Old': thuds(1, 9), 'Drums/New': claps(1, 3) },
      ...{ first: ['add Drums'], reject: 'Drums/Old', then: moved('Drums', 'Kit') },
      ...{ left: [], at: 'Kit/Old' },
    },
    {
      what: 'was named by itself, and has another name',
      ...{ files: { Drums: thuds(1, 9) }, first: ['add Drums'], reject: 'Drums' },
      ...{ then: ['move Drums to Kit', 'read Kit'], left: [], at: 'Kit' },
    },
    {
      what: 'has most of it in a folder in it, and is put into a larger one with another name',
      files: {
        ...{ 'Packs/Acid': thuds(1, 1), 'Packs/Acid/Low': thuds(2, 6) },
        'Music/Pads': thuds(90, 99),
      },
      ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'move Packs/Acid to Music/Sour', 'add Music'],
      ...{ left: thuds(90, 99), at: 'Music/Sour' },
    },
    {
      what: 'is put with another name into one that has little more in it',
      files: { 'Packs/Acid': thuds(1, 7), 'Music/Pads': thuds(90, 90) },
      ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'move Packs/Acid to Music/Sour', 'add Music'],
      ...{ left: thuds(90, 90), at: 'Music/Sour' },
    },
    {
      what: 'is put into a larger one with the name that it had',
      files: { 'Packs/Acid': thuds(1, 9), 'Music/Pads': thuds(90, 99) },
      ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'move Packs/Acid to Music/Old/Acid', 'add Music'],
      ...{ left: thuds(90, 99), at: 'Music/Old/Acid' },
    },
    {
      what: 'is put into a larger one, has another name in it, and had no more than are kept of it',
      files: { 'Packs/Acid': thuds(1, 7), 'Music/Pads': thuds(90, 99) },
      ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'move Packs/Acid to Music/Sour', 'add Music'],
      ...{ left: thuds(90, 99), at: 'Music/Sour' },
    },
    {
      what: 'is put into a larger one and has another name in it, so that nobody can know it',
      files: { 'Packs/Acid': thuds(1, 9), 'Music/Pads': thuds(90, 99) },
      ...{ first: ['add Packs/Acid'], reject: 'Packs/Acid' },
      then: ['out Packs/Acid', 'move Packs/Acid to Music/Sour', 'add Music'],
      ...{ left: [...thuds(1, 9), ...thuds(90, 99)].sort(), at: 'Packs/Acid' },
    },
    {
      what: 'gets more beside it than it had, once it has another name',
      ...{ files: { Drums: thuds(1, 3), Loose: thuds(11, 15) }, first: ['add Drums'] },
      ...{ reject: 'Drums', then: ['move Drums to Kit', 'move Loose to Kit/Loose', 'add Kit'] },
      ...{ left: [...thuds(1, 3), ...thuds(11, 15)].sort(), at: 'Drums' },
    },
  ])('$what', async ({ files, first, reject, then, left, at }) => {
    await put(files)
    for (const step of first) await does(step)
    await say(host, { reject: [join(base, reject)], whole: 'folder', said: 'too soft' })
    await keptByEarlier()
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    expect(await told()).toEqual([aboutAt(at)])
  })
})

describe('a folder that lies in two places', () => {
  const COPIES: Files = { ...DRUMS, 'Copies/Old': thuds(1, 3), Loose: claps(1, 1) }

  it('is out in both where both were rejected in one sentence, and each is told, also while one is out of the library', async () => {
    await put(COPIES)
    for (const step of ['add Drums', 'add Copies']) await does(step)
    const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    for (const step of ['out Copies', 'add Loose', 'add Copies']) {
      await does(step)
      expect(await offered()).toEqual(thuds(4, 6))
      expect([...(await told())].sort()).toEqual(['Copies/Old', 'Drums/Old'].map(aboutAlone))
    }
  })

  it('is out in both where one was rejected, and the other is named while that is out of the library', async () => {
    await put(COPIES)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    for (const step of ['out Drums', 'add Copies']) await does(step)
    expect(await offered()).toEqual([])
    expect(await told()).toEqual([aboutAt('Copies/Old')])
    await does('add Drums')
    expect(await offered()).toEqual(thuds(4, 6))
  })

  it('is on offer in the one that is allowed alone, where the other came in sight and nobody wrote that down', async () => {
    await put(COPIES)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    for (const step of ['out Drums', 'add Copies', 'read Drums']) await does(step)
    expect(await offered()).toEqual(thuds(4, 6))
    expect([...(await told())].sort()).toEqual(['Copies/Old', 'Drums/Old'].map(aboutAt))
    await say(host, { allow: [join(base, 'Copies/Old')] })
    expect(await told()).toEqual([aboutAt('Drums/Old')])
    expect(await offered()).toEqual(thuds(1, 6))
  })

  it('is rejected as it was said where only the other is rejected again, and nobody wrote down that it came in sight', async () => {
    await put(COPIES)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    for (const step of ['out Drums', 'add Copies', 'read Drums', 'reject Copies/Old']) {
      await does(step)
    }
    expect([...(await told())].sort()).toEqual([
      expect.stringMatching(/Copies\/Old".*"too loud"/),
      expect.stringMatching(/Drums\/Old".*"too soft"/),
    ])
    expect(await offered()).toEqual(thuds(4, 6))
  })

  it.each<readonly [what: string, step: string, left: readonly string[]]>([
    ['one of them once more', 'reject Copies/Old', thuds(4, 6)],
    ['but for one sound', 'allow Copies/Old/Thud 1.wav', ['Thud 1', ...thuds(4, 6)]],
  ])(
    'is out in both where both were rejected in one sentence, and %s while the other is out of the library',
    async (_, step, left) => {
      await put(COPIES)
      for (const each of ['add Drums', 'add Copies']) await does(each)
      const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
      await say(host, { reject: both, whole: 'folder', said: 'too soft' })
      for (const each of ['out Drums', step, 'add Drums']) await does(each)
      expect(await offered()).toEqual(left)
      expect([...(await told())].sort()).toEqual(['Copies/Old', 'Drums/Old'].map(aboutAt))
    },
  )

  it('keeps the reason of another one that gets the place of one, where both were rejected in one sentence', async () => {
    await put({ ...COPIES, 'Acid/Old': thuds(10, 12) })
    for (const step of ['add Drums', 'add Copies', 'add Acid']) await does(step)
    const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    const steps = ['reject Acid/Old', 'out Copies', 'move Copies to Bin', ...anew('Acid', 'Copies')]
    for (const step of steps) await does(step)
    expect(await offered()).toEqual(thuds(4, 6))
    // Nobody knows where the one is by now that lay there before.
    expect([...(await told())].sort()).toEqual([
      expect.stringMatching(/Copies\/Old".*"too loud"/),
      expect.stringMatching(/Copies\/Old".*"too soft"/),
      expect.stringMatching(/Drums\/Old".*"too soft"/),
    ])
  })

  it('is one of the two and not both, where each was rejected for a reason of its own and a third copy is named alone', async () => {
    await put({ ...COPIES, 'Kit/Old': thuds(1, 3) })
    for (const step of ['add Drums', 'add Copies', 'reject Copies/Old']) await does(step)
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    for (const step of ['out Drums', 'out Copies', 'add Kit']) await does(step)
    expect(await offered()).toEqual([])
    expect([...(await told())].sort()).toEqual([
      expect.stringMatching(/Drums\/Old".*"too soft"/),
      expect.stringMatching(/Kit\/Old".*"too loud"/),
    ])
  })

  it.each<readonly [where: string, allowed: readonly string[], left: readonly string[]]>([
    ['nothing of what they allowed in the other alone', ['Copies'], []],
    ['what they allowed in both', ['Copies', 'Drums'], thuds(8, 8)],
  ])('leaves in one %s, once the other is taken out', async (_, allowed, left) => {
    // More folders than a rejected one is known by.
    const all = (root: string): Files =>
      Object.fromEntries([...'ABCDEFGHI'].map((name, at) => [`${root}/Old/${name}`, thuds(at, at)]))
    await put({ ...all('Drums'), ...all('Copies') })
    for (const step of ['add Drums', 'add Copies']) await does(step)
    const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    for (const root of allowed) await does(`allow ${root}/Old/I`)
    expect(await offered()).toEqual(thuds(8, 8))
    await does('out Copies')
    expect(await offered()).toEqual(left)
    const toldOf = (root: string): unknown => {
      const but = `, but for ${JSON.stringify(join(base, root, 'Old/I'))}`
      return expect.stringMatching(`${root}/Old" .*${allowed.includes(root) ? but : '-\\d\\d'}$`)
    }
    expect([...(await told())].sort()).toEqual(['Copies', 'Drums'].map(toldOf))
  })

  it.each([
    [12, 1],
    [3, 1],
    [30, 3],
  ])(
    'goes over to a new disk with all of %i in it but for %i, once the old one is taken out',
    async (count, less) => {
      const own = thuds(90, 92)
      await put({
        ...{ 'Old/Packs/Acid': thuds(1, count), 'Old/Own': own },
        ...{ 'New/Packs/Acid': thuds(1, count - less), 'New/Own': own },
      })
      await does('add Old')
      await say(host, { reject: [join(base, 'Old/Packs/Acid')], whole: 'folder', said: 'too soft' })
      for (const step of ['add New', 'out Old']) await does(step)
      expect(await offered()).toEqual(own)
      expect(await told()).toEqual([aboutAt('New/Packs/Acid')])
    },
  )

  it.each([
    ['is thrown away before', ['move Copies to Bin', 'out Copies', 'ALLOW', 'add Drums/Old']],
    ['is thrown away after that', ['ALLOW', 'move Copies to Bin', 'out Copies', 'add Drums/Old']],
    ['is taken out after that', ['ALLOW', 'out Copies', 'add Drums/Old']],
  ])(
    'is on offer again once one of them is allowed, where the other was rejected as well and %s',
    async (_, steps) => {
      await put(COPIES)
      for (const step of ['add Drums', 'add Copies']) await does(step)
      const [one, other] = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
      await say(host, { reject: [other], whole: 'folder', said: 'too soft' })
      await say(host, { reject: [one], whole: 'folder', said: 'not these either' })
      for (const step of steps) {
        if (step === 'ALLOW') await say(host, { allow: [one] })
        else await does(step)
      }
      expect(await offered()).toEqual(thuds(1, 6))
    },
  )
})

// Each of them is a word of its own, and what lies at the place of the one says nothing of the other.
describe('two folders that were both rejected', () => {
  const COPIES: Files = {
    ...{ 'Packs/Old': thuds(1, 3), 'Packs/Own': thuds(4, 6) },
    ...{ 'Mine/Good': thuds(1, 3), 'Mine/Own': thuds(7, 9), Loose: claps(1, 1) },
    'Box/New': thuds(11, 13),
  }
  /** Two that have nothing in common, in one folder that was named. */
  const OTHERS: Files = {
    ...{ 'Packs/Old': thuds(1, 3), 'Packs/New': thuds(11, 13), 'Packs/Own': thuds(4, 6) },
    ...{ 'Mine/Good': thuds(1, 3), 'Mine/Own': thuds(7, 9), Loose: claps(1, 1) },
  }
  /** The other one gets the place of the first, which is elsewhere then. */
  const SWAPPED = ['move Packs/Old to Kit/Old', 'move Packs/New to Packs/Old', 'add Packs']

  interface Both {
    readonly what: string
    readonly files?: Files
    readonly first?: readonly string[]
    /** What they reject in one call each. */
    readonly out?: readonly (readonly string[])[]
    readonly then: readonly Then[]
  }

  it.each<Both>([
    {
      what: 'one of two copies is moved, and the other one is where it was',
      then: [
        [
          ['move Packs/Old to Kit/Old', 'add Packs'],
          ['Mine/Own', 'Packs/Own'],
          ...['Mine/Good', 'Packs/Old'],
        ],
        [['add Kit'], ['Mine/Own', 'Packs/Own'], 'Kit/Old', 'Mine/Good'],
      ],
    },
    {
      what: 'one of two copies is allowed while the other one is out of sight, which comes back',
      then: [
        [['out Mine', 'allow Packs/Old'], ['Packs/Old', 'Packs/Own'], 'Mine/Good'],
        [['add Mine'], ['Mine/Own', 'Packs/Old', 'Packs/Own'], 'Mine/Good'],
      ],
    },
    {
      what: 'one of two copies has left its place and is called as the other one now, which is out of sight',
      then: [
        [
          ['out Mine', 'move Packs/Old to Packs/Good', 'add Packs'],
          ['Packs/Own'],
          ...['Mine/Good', 'Packs/Good'],
        ],
        [
          ['move Box/New to Packs/Old', 'add Packs'],
          ['Packs/Old', 'Packs/Own'],
          ...['Mine/Good', 'Packs/Good'],
        ],
        [['add Mine'], ['Mine/Own', 'Packs/Old', 'Packs/Own'], 'Mine/Good', 'Packs/Good'],
      ],
    },
    {
      what: 'both copies go into one folder at once and have other names there',
      then: [
        [
          [
            ...['out Packs', 'out Mine', 'move Packs/Old to Kit/A', 'move Mine/Good to Kit/B'],
            'add Kit',
          ],
          [],
          ...['Kit/A', 'Kit/B'],
        ],
        [['allow Kit/A'], ['Kit/A'], 'Kit/B'],
      ],
    },
    {
      what: 'both copies are called alike, and nobody can tell which of them was moved',
      files: { ...COPIES, 'Mine/Good': [], 'Mine/Old': thuds(1, 3) },
      out: [['Packs/Old', 'Mine/Old']],
      then: [
        [
          ['out Packs', 'out Mine', 'move Packs/Old to Kit/Old', 'add Kit'],
          [],
          ...['Kit/Old', 'Packs/Old'],
        ],
        [['add Mine'], ['Mine/Own'], 'Kit/Old', 'Mine/Old'],
      ],
    },
    {
      what: 'both copies are out of sight, and what comes then is called as one of them',
      then: [
        [
          ['out Mine', 'out Packs', 'move Packs/Old to Kit/Old', 'add Kit'],
          [],
          ...['Kit/Old', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'one of two copies is thrown away, and the other one goes elsewhere with all that is around it then, which another program sees first',
      then: [
        [
          ['move Mine/Good to Bin/Good', 'add Mine', 'move Packs to Kit', 'read Kit'],
          ['Kit/Own', 'Mine/Own'],
          ...['Kit/Old', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'one of them has no more than nine of the ten that are in the other one, and both are out of sight when a third one comes that has all ten',
      files: {
        ...{ 'Packs/Old': thuds(1, 10), 'Packs/Own': thuds(14, 16) },
        ...{ 'Mine/Good': thuds(1, 9), 'Mine/Own': thuds(17, 19), 'Kit/Set': thuds(1, 10) },
      },
      then: [[['out Mine', 'out Packs', 'add Kit'], [], 'Kit/Set', 'Mine/Good']],
    },
    {
      // What is thrown away of the other one says nothing of this one.
      what: 'the other one has half of it and gets another name twice, and they copy the rest, while this one is out of sight',
      files: {
        ...{ ...COPIES, 'Packs/Old': thuds(1, 6), 'Packs/Own': thuds(14, 16) },
        'Kit/Picks': thuds(4, 6),
      },
      then: [
        [
          [
            ...['out Packs', 'move Mine/Good to Mine/Mid', 'add Mine'],
            ...['move Mine/Mid to Mine/Fine', 'add Mine', 'add Kit'],
          ],
          ['Kit/Picks', 'Mine/Own'],
          ...['Mine/Fine', 'Packs/Old'],
        ],
      ],
    },
    {
      what: 'the second one gets the place of the first, which is found elsewhere after that',
      ...{ files: OTHERS, first: ['add Packs'], out: [['Packs/Old'], ['Packs/New']] },
      then: [
        [[...SWAPPED, 'add Loose'], ['Loose', 'Packs/Own'], 'Packs/Old', 'Packs/Old'],
        [['add Kit'], ['Loose', 'Packs/Own'], 'Kit/Old', 'Packs/Old'],
        [['allow Packs/Old'], ['Loose', 'Packs/Old', 'Packs/Own'], 'Kit/Old'],
      ],
    },
    {
      what: 'the same where both were rejected in one sentence, and the second one goes on from there',
      ...{ files: OTHERS, first: ['add Packs'], out: [['Packs/Old', 'Packs/New']] },
      then: [
        // Two lines that say the same are told once.
        [[...SWAPPED, 'add Loose'], ['Loose', 'Packs/Own'], 'Packs/Old'],
        [
          ['move Packs/Old to Else/Old', 'add Else', 'add Packs'],
          ['Loose', 'Packs/Own'],
          ...['Else/Old', 'Packs/Old'],
        ],
        [['add Kit'], ['Loose', 'Packs/Own'], 'Else/Old', 'Kit/Old'],
      ],
    },
    {
      what: 'the same, where a copy of the first one is allowed before that is found',
      ...{ files: OTHERS, first: ['add Packs', 'add Mine'] },
      out: [['Packs/Old', 'Mine/Good'], ['Packs/New']],
      then: [
        [
          [...SWAPPED, 'allow Mine/Good', 'add Loose'],
          ['Loose', 'Mine/Good', 'Mine/Own', 'Packs/Own'],
          ...['Packs/Old', 'Packs/Old'],
        ],
        [['add Kit'], ['Loose', 'Mine/Good', 'Mine/Own', 'Packs/Own'], ...['Kit/Old', 'Packs/Old']],
      ],
    },
  ])('$what', async ({ files = COPIES, first = ['add Packs', 'add Mine'], out, then }) => {
    await put(files)
    for (const step of first) await does(step)
    for (const [index, paths] of (out ?? [['Packs/Old', 'Mine/Good']]).entries()) {
      const reject = paths.map((path) => join(base, path))
      await say(host, { reject, whole: 'folder', said: ['too soft', 'too loud'][index] })
    }
    await comesTo(then)
  })
})

describe('a folder that was rejected in two places, and allowed in one of them', () => {
  const TWO: Files = {
    ...{ ...DRUMS, 'Copies/Old': thuds(1, 3), 'Copies/Own': thuds(11, 13) },
    Loose: claps(1, 1),
  }
  /** The two are called otherwise. */
  const GOOD: Files = { ...DRUMS, 'Copies/Good': thuds(1, 3), 'Copies/Own': thuds(11, 13) }
  const PACK: Files = Object.fromEntries(
    [...'ABCDE'].map((name, at) => [`Packs/Acid/${name}`, thuds(2 * at + 1, 2 * at + 2)]),
  )
  const MINE: Files = { 'Mine/B': thuds(3, 4), 'Mine/Own': thuds(11, 13) }
  /** One in a pack, and a copy of it among theirs with another name, which is the one that they allow. */
  const LIKED: Files = {
    ...{ 'Packs/Old': thuds(1, 3), 'Packs/Own': thuds(4, 6) },
    ...{ 'Mine/Good': thuds(1, 3), 'Mine/Own': thuds(7, 9) },
  }
  const LIKES = { out: ['Packs/Old', 'Mine/Good'], allow: 'Mine/Good' }
  /** The same, with one more copy of it elsewhere, that is called as the one in the pack. */
  const THREE: Files = {
    ...{ ...LIKED, 'Else/Old': thuds(1, 3), 'Else/Own': thuds(10, 12) },
    Loose: claps(1, 1),
  }

  /** One with two folders in it, and a copy of all that. */
  const PARTS: Files = {
    ...{ 'Packs/Kit/Low': thuds(1, 6), 'Packs/Kit/High': thuds(7, 9) },
    ...{ 'Mine/Kit/Low': thuds(1, 6), 'Mine/Kit/High': thuds(7, 9) },
    ...{ 'Packs/Own': thuds(16, 18), 'Mine/Own': thuds(19, 21) },
  }
  const KITS = { out: ['Packs/Kit', 'Mine/Kit'], allow: 'Mine/Kit' }

  interface Two {
    readonly what: string
    readonly files?: Files
    readonly first?: readonly string[]
    readonly out?: readonly string[]
    readonly whole?: Said['whole']
    /** What is done once they are rejected, until one of them is allowed. */
    readonly before?: readonly string[]
    readonly allow?: string
    /** Whether that is said in the call which rejects them. */
    readonly isAtOnce?: boolean
    /** Whether an earlier live-mix has kept that. */
    readonly isOlder?: boolean
    readonly then: readonly Then[]
  }

  it.each<Two>([
    ...[false, true].map((isOlder): Two => {
      return {
        what: `the allowed one is taken out, and named again${isOlder ? ', and an earlier live-mix kept that' : ''}`,
        isOlder,
        then: [
          [['out Copies'], ['Drums/New'], 'Drums/Old'],
          [['add Copies'], ['Copies/Old', 'Copies/Own', 'Drums/New'], 'Drums/Old'],
        ],
      }
    }),
    {
      // Of what an earlier live-mix has kept nobody knows where copies of it lay, so that goes by its name.
      what: 'an earlier live-mix kept that, and the allowed one goes elsewhere while a third one lies where it did all the time',
      files: { ...LIKED, 'More/Set': thuds(1, 3), 'More/Own': thuds(10, 12) },
      first: ['add Packs', 'add Mine', 'add More'],
      ...{ ...LIKES, isOlder: true },
      then: [
        [
          ['out Mine', 'move Mine/Good to Kit/Good', 'add Mine'],
          ['Mine/Own', 'More/Own', 'More/Set', 'Packs/Own'],
          'Packs/Old',
        ],
        [['add Kit', 'out Packs'], ['Kit/Good', 'Mine/Own', 'More/Own'], 'More/Set'],
      ],
    },
    {
      what: 'a third one is taken for the rejected one while that is out of sight, and is out of sight itself once that is back',
      files: { ...TWO, 'Else/Set': thuds(1, 3) },
      then: [
        [['out Drums', 'add Else'], ['Copies/Old', 'Copies/Own'], 'Else/Set'],
        [
          ['out Else', 'add Drums'],
          ['Copies/Old', 'Copies/Own', 'Drums/New'],
          ...['Drums/Old', 'Else/Set'],
        ],
      ],
    },
    {
      what: 'a third one has gone elsewhere with the folder around it, and the allowed one goes under another name',
      files: {
        ...LIKED,
        ...{ 'More/Set': thuds(1, 3), 'More/Own': thuds(10, 12), 'Kit/Own': thuds(13, 15) },
      },
      first: ['add Packs', 'add Mine', 'add More'],
      ...{ out: ['Packs/Old'], allow: 'Mine/Good', isAtOnce: true },
      then: [
        [
          [
            ...[...moved('More', 'Else'), 'move Mine/Good to Kit/Fine'],
            ...['add Mine', 'add Kit', 'out Packs'],
          ],
          ['Else/Own', 'Kit/Fine', 'Kit/Own', 'Mine/Own'],
          'Else/Set',
        ],
      ],
    },
    {
      what: 'the allowed one gets another name while a third one comes beside it that is called as the rejected one',
      ...{ files: { ...LIKED, 'More/Old': thuds(1, 3) }, first: ['add Packs', 'add Mine'] },
      ...LIKES,
      then: [
        [
          ['move Mine/Good to Mine/Set', 'move More/Old to Mine/Old', 'add Mine'],
          ['Mine/Old', 'Mine/Own', 'Mine/Set', 'Packs/Own'],
          'Packs/Old',
        ],
        [['out Packs'], ['Mine/Own', 'Mine/Set'], 'Mine/Old'],
      ],
    },
    {
      what: 'the rejected one is taken out, moved and named',
      then: [
        [['out Drums'], ['Copies/Old', 'Copies/Own'], 'Drums/Old'],
        [moved('Drums', 'Box'), ['Box/New', 'Copies/Old', 'Copies/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'the rejected one is moved while it is named',
      then: [[moved('Drums', 'Box'), ['Box/New', 'Copies/Old', 'Copies/Own'], 'Box/Old']],
    },
    {
      what: 'the rejected one is thrown away, and the allowed one is moved after that',
      then: [
        [
          ['move Drums/Old to Bin/Old', 'add Drums'],
          ['Copies/Old', 'Copies/Own', 'Drums/New'],
          'Drums/Old',
        ],
        [anew('Copies', 'Box'), ['Box/Old', 'Box/Own', 'Drums/New'], 'Drums/Old'],
      ],
    },
    ...[TWO, GOOD].map((files): Two => {
      const name = files === TWO ? 'Old' : 'Good'
      return {
        what: `the rejected one is out of sight while the allowed one, ${name}, is moved`,
        ...{ files, out: ['Drums/Old', `Copies/${name}`], allow: `Copies/${name}` },
        then: [
          [['out Drums', ...anew('Copies', 'Box')], [`Box/${name}`, 'Box/Own'], 'Drums/Old'],
          [['add Drums'], [`Box/${name}`, 'Box/Own', 'Drums/New'], 'Drums/Old'],
        ],
      }
    }),
    {
      what: 'the allowed one is out of sight while the rejected one is moved, so that nobody can tell which it is',
      then: [
        [['out Copies', ...anew('Drums', 'Box')], ['Box/New', 'Box/Old'], 'Drums/Old'],
        [['add Copies'], ['Box/New', 'Copies/Old', 'Copies/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'the same, where the two are called otherwise',
      ...{ files: GOOD, out: ['Drums/Old', 'Copies/Good'], allow: 'Copies/Good' },
      then: [
        [['out Copies', ...anew('Drums', 'Box')], ['Box/New'], 'Box/Old'],
        [['add Copies'], ['Box/New', 'Copies/Good', 'Copies/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'the same, where the library itself follows the rejected one',
      then: [
        [['out Copies'], ['Drums/New'], 'Drums/Old'],
        [moved('Drums', 'Box'), ['Box/New'], 'Box/Old'],
        [['add Copies'], ['Box/New', 'Copies/Old', 'Copies/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'both are moved while they are out of sight, so that nobody can tell which is which',
      then: [
        [
          ['out Copies', 'out Drums', ...moved('Drums', 'Box'), ...moved('Copies', 'Cab')],
          ['Box/New', 'Box/Old', 'Cab/Old', 'Cab/Own'],
          'Drums/Old',
        ],
      ],
    },
    {
      what: 'the same, where the two are called otherwise, and the rejected one is named first',
      ...{ files: GOOD, out: ['Drums/Old', 'Copies/Good'], allow: 'Copies/Good' },
      then: [
        [['out Copies'], ['Drums/New'], 'Drums/Old'],
        [['out Drums', 'move Copies to Cab', ...moved('Drums', 'Box')], ['Box/New'], 'Box/Old'],
        [['add Cab'], ['Box/New', 'Cab/Good', 'Cab/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'both are moved while they are named',
      then: [
        [['move Copies to Cab'], ['Drums/New'], 'Drums/Old'],
        [moved('Drums', 'Box'), ['Box/New'], 'Box/Old'],
        [['add Cab'], ['Box/New', 'Cab/Old', 'Cab/Own'], 'Box/Old'],
      ],
    },
    {
      what: 'the rejected one is larger, and has a copy of the allowed one in it',
      files: {
        ...{ 'Packs/Acid': thuds(1, 3), 'Packs/Bass': thuds(4, 6), 'Packs/Crash': thuds(7, 9) },
        ...{ 'Copies/Acid': thuds(1, 3), 'Copies/Own': thuds(11, 13) },
      },
      first: ['add Packs', 'add Copies'],
      ...{ out: ['Packs', 'Copies/Acid'], allow: 'Copies/Acid' },
      then: [
        [['out Copies'], [], 'Packs'],
        [['add Copies', 'out Packs'], ['Copies/Acid', 'Copies/Own'], 'Packs'],
        [['out Copies', ...moved('Packs', 'Music/Packs')], [], 'Music/Packs'],
        [['add Copies'], ['Copies/Acid', 'Copies/Own'], 'Music/Packs'],
      ],
    },
    {
      what: 'the same, where the rejected one is thrown away and the allowed one is moved',
      files: {
        ...{ 'Packs/Acid': thuds(1, 3), 'Packs/Bass': thuds(4, 6), 'Packs/Crash': thuds(7, 9) },
        ...{ 'Copies/Acid': thuds(1, 3), 'Copies/Own': thuds(11, 13) },
      },
      first: ['add Packs', 'add Copies'],
      ...{ out: ['Packs', 'Copies/Acid'], allow: 'Copies/Acid' },
      then: [
        [
          ['out Packs', 'move Packs to Bin/Packs', ...anew('Copies', 'Box')],
          ['Box/Acid', 'Box/Own'],
          'Packs',
        ],
      ],
    },
    {
      what: 'the allowed one is the first of them, which was moved twice before a copy came to where it lay',
      files: { ...DRUMS, 'Spare/Old': thuds(1, 3), 'Copies/Old': thuds(1, 3) },
      ...{ first: ['add Drums'], out: ['Drums/Old'] },
      before: [...anew('Drums', 'Box'), ...anew('Box', 'Kit'), ...moved('Spare', 'Drums')],
      allow: 'Kit/Old',
      then: [
        [['out Kit'], [], 'Drums/Old'],
        [moved('Copies', 'Box'), ['Box/Old'], 'Drums/Old'],
      ],
    },
    {
      what: 'a third one, of which nobody said anything, was in sight all the time',
      files: { ...TWO, 'Kit/Old': thuds(1, 3) },
      first: ['add Kit', 'add Drums', 'add Copies'],
      then: [
        [['out Copies', 'add Loose'], ['Drums/New', 'Kit/Old', 'Loose'], 'Drums/Old'],
        [['out Drums'], ['Kit/Old', 'Loose'], 'Drums/Old'],
        [['add Copies'], ['Copies/Old', 'Copies/Own', 'Loose'], 'Kit/Old'],
      ],
    },
    {
      what: 'the allowed one was named by itself, and gets the name of the rejected one',
      files: { ...DRUMS, Copies: thuds(1, 3) },
      ...{ out: ['Drums/Old', 'Copies'], allow: 'Copies' },
      then: [[['out Drums', ...moved('Copies', 'Old')], ['Old'], 'Drums/Old']],
    },
    {
      what: 'two of three are allowed, and one of these is out of sight',
      files: { ...TWO, 'Kit/Old': thuds(1, 3) },
      first: ['add Drums', 'add Copies', 'add Kit'],
      out: ['Drums/Old', 'Copies/Old', 'Kit/Old'],
      then: [
        [['allow Kit/Old', 'out Copies'], ['Drums/New', 'Kit/Old'], 'Drums/Old'],
        [['out Kit'], ['Drums/New'], 'Drums/Old'],
        [['add Kit', ...anew('Drums', 'Box')], ['Box/New', 'Box/Old', 'Kit/Old'], 'Drums/Old'],
        [['add Copies'], ['Box/New', 'Copies/Old', 'Copies/Own', 'Kit/Old'], 'Box/Old'],
      ],
    },
    {
      what: 'the allowed one is rejected again, and both are moved',
      then: [
        [
          ['reject Copies/Old', 'out Copies', ...anew('Drums', 'Cab'), ...moved('Copies', 'Box')],
          ['Box/Own', 'Cab/New'],
          ...['Box/Old', 'Cab/Old'],
        ],
      ],
    },
    {
      what: 'both lie in one that was named, and that is moved',
      files: { ...DRUMS, 'Drums/Copy/Old': thuds(1, 3), 'Drums/Copy/Own': thuds(11, 13) },
      ...{ first: ['add Drums'], out: ['Drums/Old', 'Drums/Copy/Old'], allow: 'Drums/Copy/Old' },
      then: [[anew('Drums', 'Box'), ['Box/Copy/Old', 'Box/Copy/Own', 'Box/New'], 'Box/Old']],
    },
    {
      what: 'the allowed one is put elsewhere in the one that was named, and the rejected one is moved after that',
      then: [
        [
          ['move Copies/Old to Copies/Sub/Old', 'add Copies'],
          ['Copies/Own', 'Copies/Sub/Old', 'Drums/New'],
          'Drums/Old',
        ],
        [anew('Drums', 'Box'), ['Box/New', 'Copies/Own', 'Copies/Sub/Old'], 'Box/Old'],
      ],
    },
    {
      what: 'the allowed one comes to the very place of the rejected one',
      then: [
        [
          ['out Drums', 'move Drums to Bin', ...moved('Copies', 'Drums')],
          ['Drums/Old', 'Drums/Own'],
          'Drums/Old',
        ],
        [['add Loose', 'out Drums', 'add Drums'], ['Drums/Old', 'Drums/Own', 'Loose'], 'Drums/Old'],
      ],
    },
    {
      what: 'one sound of their own lies beside the allowed one, and the rejected one is out of sight',
      files: { ...TWO, 'Copies/Own': thuds(11, 11) },
      then: [
        [['out Drums', 'add Loose'], ['Copies/Old', 'Copies/Own', 'Loose'], 'Drums/Old'],
        [['add Drums'], ['Copies/Old', 'Copies/Own', 'Drums/New', 'Loose'], 'Drums/Old'],
      ],
    },
    {
      what: 'the allowed one is thrown away, and the rejected one is moved, so that it can be either',
      then: [
        [['move Copies/Old to Bin/Old', 'add Copies'], ['Copies/Own', 'Drums/New'], 'Drums/Old'],
        [anew('Drums', 'Box'), ['Box/New', 'Box/Old', 'Copies/Own'], 'Drums/Old'],
      ],
    },
    {
      what: 'the same, where the library itself follows the rejected one',
      then: [
        [
          ['move Copies/Old to Bin/Old', 'add Copies', ...moved('Drums', 'Box')],
          ['Box/New', 'Copies/Own'],
          'Box/Old',
        ],
      ],
    },
    {
      what: 'the allowed one is thrown away, and the rejected one is put elsewhere in the one that was named',
      then: [
        [
          [...['move Drums/Old to Drums/Sub/Old', 'move Copies/Old to Bin/Old'], 'add Copies'],
          ['Copies/Own', 'Drums/New'],
          'Drums/Old',
        ],
        [['add Drums'], ['Copies/Own', 'Drums/New', 'Drums/Sub/Old'], 'Drums/Old'],
      ],
    },
    {
      what: 'the rejected one is rejected once more, and is out of sight then',
      then: [
        [
          ['reject Drums/Old', 'out Drums', 'add Loose'],
          ['Copies/Old', 'Copies/Own', 'Loose'],
          'Drums/Old',
        ],
        [['add Drums'], ['Copies/Old', 'Copies/Own', 'Drums/New', 'Loose'], 'Drums/Old'],
      ],
    },
    {
      what: 'the allowed one was out as a part of a pack that is out of sight, and that comes back',
      files: { ...PACK, ...MINE },
      ...{ first: ['add Packs'], out: ['Packs/Acid'], before: ['out Packs', 'add Mine'] },
      allow: 'Mine/B',
      then: [
        [['add Packs'], ['Mine/B', 'Mine/Own'], 'Packs/Acid'],
        [['out Mine'], [], 'Packs/Acid'],
        [anew('Packs', 'Music/Packs'), [], 'Music/Packs/Acid'],
        [['add Mine'], ['Mine/B', 'Mine/Own'], 'Music/Packs/Acid'],
      ],
    },
    {
      what: 'the same, where the pack is moved before it comes back',
      files: { ...PACK, ...MINE },
      ...{ first: ['add Packs'], out: ['Packs/Acid'], before: ['out Packs', 'add Mine'] },
      allow: 'Mine/B',
      then: [
        [moved('Packs', 'Music/Packs'), ['Mine/B', 'Mine/Own'], 'Music/Packs/Acid'],
        [['out Mine'], [], 'Music/Packs/Acid'],
        [['add Mine'], ['Mine/B', 'Mine/Own'], 'Music/Packs/Acid'],
      ],
    },
    {
      what: 'the allowed one lay at two places before, and a third one comes to one of them',
      files: { ...DRUMS, 'Spare/Old': thuds(1, 3), 'Copies/Old': thuds(1, 3) },
      ...{ first: ['add Drums'], out: ['Drums/Old'] },
      before: [...anew('Drums', 'Box'), ...anew('Box', 'Kit'), ...moved('Spare', 'Drums')],
      allow: 'Kit/Old',
      then: [[moved('Copies', 'Box'), ['Box/Old', 'Kit/New', 'Kit/Old'], 'Drums/Old']],
    },
    {
      what: 'a larger one, of which nobody said anything, is called as the allowed one was',
      files: { ...TWO, 'Else/Copies/Old': [...thuds(1, 3), ...thuds(21, 30)] },
      then: [
        [
          ['out Copies', 'out Drums', 'add Else', ...moved('Drums', 'Box')],
          ['Box/New', 'Box/Old', 'Else/Copies/Old'],
          'Drums/Old',
        ],
        [['add Copies'], ['Box/New', 'Copies/Old', 'Copies/Own', 'Else/Copies/Old'], 'Box/Old'],
      ],
    },
    {
      what: 'the allowed one has more in it, and is moved while both are out of sight',
      files: {
        ...{ 'Packs/Old': thuds(1, 3), 'Packs/Own': thuds(7, 9) },
        ...{ 'Mine/Drums/Old': thuds(1, 3), 'Mine/Drums/New': thuds(4, 6) },
      },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Old', 'Mine/Drums'], allow: 'Mine/Drums' },
      then: [
        [
          ['out Mine', 'out Packs', 'move Mine/Drums to Kit/Drums', 'add Kit'],
          ['Kit/Drums/New', 'Kit/Drums/Old'],
          'Packs/Old',
        ],
        [['add Packs'], ['Kit/Drums/New', 'Kit/Drums/Old', 'Packs/Own'], 'Packs/Old'],
      ],
    },
    {
      what: 'the same, where the two have one name and each has something of its own in it',
      files: {
        ...{ 'Packs/Drums/Old': thuds(1, 3), 'Packs/Drums/New': thuds(4, 6) },
        ...{ 'Mine/Drums/Old': thuds(1, 3), 'Mine/Drums/Other': thuds(7, 9) },
      },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Drums', 'Mine/Drums'], allow: 'Mine/Drums' },
      then: [
        [
          ['out Mine', 'out Packs', 'move Mine/Drums to Kit/Drums', 'add Kit'],
          ['Kit/Drums/Old', 'Kit/Drums/Other'],
          'Packs/Drums',
        ],
        [['add Packs'], ['Kit/Drums/Old', 'Kit/Drums/Other'], 'Packs/Drums'],
      ],
    },
    {
      what: 'the rejected one has more in it, one of its folders is called as the allowed one, and it is moved',
      files: {
        ...{ 'Packs/Drums/Old': thuds(1, 3), 'Packs/Drums/New': thuds(4, 6) },
        ...{ 'Mine/Drums/Old': thuds(1, 3), 'Mine/Own': thuds(11, 13) },
      },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Drums', 'Mine/Drums/Old'], allow: 'Mine/Drums/Old' },
      then: [
        [['out Mine', 'out Packs', 'move Packs/Drums to Kit/Drums', 'add Kit'], [], 'Kit/Drums'],
        [['add Mine'], ['Mine/Drums/Old', 'Mine/Own'], 'Kit/Drums'],
      ],
    },
    {
      what: 'one of the folders in the rejected one is moved, and the allowed one has another name than that',
      files: { ...PACK, 'Mine/Good': thuds(3, 4), 'Mine/Own': thuds(11, 13) },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Acid', 'Mine/Good'], allow: 'Mine/Good' },
      then: [
        [['out Mine', 'out Packs', 'move Packs/Acid/B to Kit/B', 'add Kit'], [], 'Kit/B'],
        [['add Mine'], ['Mine/Good', 'Mine/Own'], 'Kit/B'],
      ],
    },
    {
      what: 'the allowed one is moved while no more is in sight than one of the folders in the rejected one',
      files: { ...PACK, ...MINE },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Acid', 'Mine/B'], allow: 'Mine/B' },
      then: [
        [
          ['out Packs', 'move Packs/Acid/C to Kit/C', 'add Kit', ...moved('Mine/B', 'Own/B')],
          ['Mine/B', 'Mine/Own', 'Own/B'],
          'Kit/C',
        ],
        [['add Mine', 'out Mine', 'out Kit'], ['Own/B'], 'Packs/Acid'],
        [['add Packs'], ['Own/B'], 'Packs/Acid'],
      ],
    },
    {
      what: 'the allowed one is thrown away and the rejected one after it, while a third one is called as that',
      files: { ...LIKED, 'Box/Old': thuds(1, 3), 'Box/Own': thuds(10, 12) },
      ...{ first: ['add Packs', 'add Mine', 'add Box'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Bin/Good', 'add Mine', 'move Packs/Old to Bin/Old', 'add Packs'],
          ['Box/Own', 'Mine/Own', 'Packs/Own'],
          'Box/Old',
        ],
      ],
    },
    {
      what: 'the same, while a larger one is called as the allowed one was',
      files: { ...LIKED, 'Else/Good/Old': thuds(1, 3), 'Else/Good/Many': thuds(10, 20) },
      ...{ first: ['add Packs', 'add Mine', 'add Else'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Bin/Good', 'add Mine', 'move Packs/Old to Bin/Old', 'add Packs'],
          ['Else/Good/Many', 'Mine/Own', 'Packs/Own'],
          'Else/Good/Old',
        ],
      ],
    },
    {
      what: 'a third one is called as the allowed one, and the rejected one is moved and thrown away',
      files: { ...LIKED, 'Box/Good': thuds(1, 3), 'Box/Own': thuds(10, 12) },
      ...{ first: ['add Packs', 'add Mine', 'add Box'], ...LIKES },
      then: [
        [
          ['move Packs/Old to Kit/Old', 'add Kit', 'add Packs'],
          ['Box/Good', 'Box/Own', 'Mine/Good', 'Mine/Own', 'Packs/Own'],
          'Kit/Old',
        ],
        [
          ['move Kit/Old to Bin/Old', 'add Kit'],
          ['Box/Good', 'Box/Own', 'Mine/Good', 'Mine/Own', 'Packs/Own'],
          'Kit/Old',
        ],
      ],
    },
    {
      what: 'the allowed one is put into the rejected one',
      then: [
        [
          ['move Copies/Old to Drums/Old/Old', 'add Drums', 'add Copies'],
          ['Copies/Own', 'Drums/New'],
          'Drums/Old',
        ],
        [['add Loose'], ['Copies/Own', 'Drums/New', 'Loose'], 'Drums/Old'],
      ],
    },
    {
      what: 'a third one comes to where the rejected one lay, while the allowed one is out of sight',
      files: { ...GOOD, 'Spare/Old': thuds(1, 3) },
      ...{ out: ['Drums/Old', 'Copies/Good'], allow: 'Copies/Good' },
      then: [
        [anew('Drums', 'Box'), ['Box/New', 'Copies/Good', 'Copies/Own'], 'Box/Old'],
        [['out Copies', ...moved('Spare', 'Drums')], ['Box/New'], 'Box/Old', 'Drums/Old'],
        [['add Copies'], ['Box/New', 'Copies/Good', 'Copies/Own'], 'Box/Old', 'Drums/Old'],
      ],
    },
    {
      what: 'the allowed one was named by itself, gets the name of the rejected one, and is taken out and named again',
      files: { 'Packs/Old': thuds(1, 3), 'Packs/Own': thuds(4, 6), Good: thuds(1, 3) },
      first: ['add Packs', 'add Good'],
      ...{ out: ['Packs/Old', 'Good'], allow: 'Good' },
      then: [
        [moved('Good', 'Kit/Old'), ['Kit/Old', 'Packs/Own'], 'Packs/Old'],
        [['out Packs', 'out Kit/Old', 'add Kit/Old'], ['Kit/Old'], 'Packs/Old'],
        [['add Packs'], ['Kit/Old', 'Packs/Own'], 'Packs/Old'],
      ],
    },
    {
      what: 'one of two that they allowed is rejected again, and the first one is out of sight',
      files: { ...LIKED, 'Else/Fine': thuds(1, 3), 'Else/Own': thuds(10, 12) },
      first: ['add Packs', 'add Mine', 'add Else'],
      ...{ out: ['Packs/Old', 'Mine/Good', 'Else/Fine'], allow: 'Mine/Good' },
      then: [
        [
          ['allow Else/Fine', 'reject Else/Fine', 'out Packs'],
          ['Else/Own', 'Mine/Good', 'Mine/Own'],
          ...['Else/Fine', 'Packs/Old'],
        ],
      ],
    },
    {
      what: 'the allowed one has the rejected one in it, and that gets another name there',
      ...{ files: DRUMS, first: ['add Drums'], out: ['Drums', 'Drums/Old'], allow: 'Drums' },
      then: [
        [[], ['Drums/New'], 'Drums/Old'],
        [['move Drums/Old to Drums/Low', 'add Drums'], ['Drums/New'], 'Drums/Low'],
      ],
    },
    {
      what: 'one that has nothing but the allowed one in it is rejected, and moved',
      files: { ...DRUMS, 'Copies/Old': thuds(1, 3) },
      then: [
        [['reject Copies'], ['Drums/New'], 'Copies', 'Drums/Old'],
        [anew('Copies', 'Own'), ['Drums/New'], 'Drums/Old', 'Own'],
      ],
    },
    {
      what: 'a third one is rejected after that, and both that are rejected go out of sight',
      ...{ files: THREE, first: ['add Packs', 'add Mine', 'add Else'], ...LIKES },
      then: [
        [
          ['reject Else/Old', 'out Packs', 'out Else', 'add Loose'],
          ['Loose', 'Mine/Good', 'Mine/Own'],
          ...['Else/Old', 'Packs/Old'],
        ],
        [
          ['add Packs', 'add Else'],
          ['Else/Own', 'Loose', 'Mine/Good', 'Mine/Own', 'Packs/Own'],
          ...['Else/Old', 'Packs/Old'],
        ],
      ],
    },
    {
      what: 'the same, while the allowed one is out of sight',
      ...{ files: THREE, first: ['add Packs', 'add Mine', 'add Else'], ...LIKES },
      then: [
        [
          ['out Mine', 'reject Else/Old', 'out Else', 'out Packs', 'add Mine'],
          ['Mine/Good', 'Mine/Own'],
          ...['Else/Old', 'Packs/Old'],
        ],
      ],
    },
    ...[false, true].map((isAtOnce): Two => {
      return {
        what: `the other one is on offer when it is allowed${isAtOnce ? ', in the same call' : ''}`,
        ...{ files: THREE, first: ['add Packs', 'add Mine'], out: ['Packs/Old'] },
        ...{ allow: 'Mine/Good', isAtOnce },
        then: [
          [['out Packs', 'add Loose'], ['Loose', 'Mine/Good', 'Mine/Own'], 'Packs/Old'],
          [['add Packs'], ['Loose', 'Mine/Good', 'Mine/Own', 'Packs/Own'], 'Packs/Old'],
        ],
      }
    }),
    {
      what: 'the other one is on offer when all of the folder around it is allowed',
      ...{ files: THREE, first: ['add Packs', 'add Mine'], out: ['Packs/Old'], allow: 'Mine' },
      then: [
        [['out Packs', 'add Loose'], ['Loose', 'Mine/Good', 'Mine/Own'], 'Packs/Old'],
        [['add Packs'], ['Loose', 'Mine/Good', 'Mine/Own', 'Packs/Own'], 'Packs/Old'],
      ],
    },
    ...[[], ['out Packs']].map((steps: readonly string[]): Two => {
      const end = steps.length > 0 ? ' while it is out of sight' : ''
      return {
        what: `all around the other one is allowed, and the rejected one is put into that${end}`,
        ...{ files: LIKED, first: ['add Packs', 'add Mine'] },
        ...{ out: ['Packs/Old', 'Mine'], allow: 'Mine' },
        then: [
          [
            [...steps, 'move Packs/Old to Mine/Old', 'add Mine', 'add Packs'],
            ['Mine/Good', 'Mine/Own', 'Packs/Own'],
            'Mine/Old',
          ],
        ],
      }
    }),
    {
      what: 'all around the other one is allowed, and that is moved out of it',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'] },
      ...{ out: ['Packs/Old', 'Mine'], allow: 'Mine' },
      then: [
        [
          ['out Packs', 'move Mine/Good to Kit/Good', 'add Kit', 'add Mine'],
          ['Kit/Good', 'Mine/Own'],
          'Packs/Old',
        ],
      ],
    },
    {
      what: 'there are two copies in all that they allow',
      files: { ...LIKED, 'Mine/Fine': thuds(1, 3) },
      first: ['add Packs', 'add Mine'],
      ...{ out: ['Packs/Old', 'Mine'], allow: 'Mine' },
      then: [
        [['out Packs', 'add Mine'], ['Mine/Fine', 'Mine/Good', 'Mine/Own'], 'Packs/Old'],
        [['add Packs'], ['Mine/Fine', 'Mine/Good', 'Mine/Own', 'Packs/Own'], 'Packs/Old'],
      ],
    },
    {
      what: 'all around the other one is allowed while it is out of sight, and the two never were in sight at once',
      files: { ...LIKED, 'Mine/Own': thuds(7, 12) },
      ...{ first: ['add Mine'], out: ['Mine'] },
      ...{ before: ['out Mine', 'add Packs', 'reject Packs/Old'], allow: 'Mine' },
      then: [
        [['out Packs', 'add Mine'], ['Mine/Good', 'Mine/Own'], 'Packs/Old'],
        [
          ['move Packs/Old to Mine/Old', 'add Mine', 'add Packs'],
          ['Mine/Good', 'Mine/Own', 'Packs/Own'],
          'Mine/Old',
        ],
      ],
    },
    {
      what: 'all around both is allowed, and the rejected one is thrown away',
      files: { 'Mine/Old': thuds(1, 3), 'Mine/Good': thuds(1, 3), 'Mine/Own': thuds(7, 9) },
      ...{ first: ['add Mine'], out: ['Mine/Old'], allow: 'Mine' },
      then: [[['move Mine/Old to Bin/Old', 'add Mine'], ['Mine/Good', 'Mine/Own'], 'Mine/Old']],
    },
    {
      what: 'the allowed one has folders in it, and is moved and gets another name while the rejected one is out of sight',
      files: {
        ...{ 'Packs/Old/A': thuds(1, 2), 'Packs/Old/B': thuds(3, 4), 'Packs/Own': thuds(5, 7) },
        ...{ 'Mine/Good/A': thuds(1, 2), 'Mine/Good/B': thuds(3, 4), 'Mine/Own': thuds(8, 10) },
      },
      ...{ first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          ['out Packs', 'move Mine/Good to Kit/Fine', 'add Mine', 'add Kit'],
          ['Kit/Fine/A', 'Kit/Fine/B', 'Mine/Own'],
          'Packs/Old',
        ],
      ],
    },
    {
      what: 'the allowed one is put in order in folders of its own and moved, while the rejected one is out of sight',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          [
            ...['out Packs', 'move Mine/Good/Thud 1.wav to Kit/Good/A/Thud 1.wav'],
            ...['move Mine/Good to Kit/Good/B', 'add Mine', 'add Kit'],
          ],
          ['Kit/Good/A', 'Kit/Good/B', 'Mine/Own'],
          'Packs/Old',
        ],
      ],
    },
    {
      what: 'the rejected one has more in it than the other, and that is thrown away while nobody sees it',
      files: { ...TWO, 'Drums/Old': thuds(1, 7), 'Drums/New': thuds(8, 9) },
      ...{ first: ['add Drums'], out: ['Drums/Old'] },
      before: ['out Drums', 'add Copies', 'reject Copies/Old'],
      then: [
        [
          [...thuds(5, 7).map((each) => `delete Drums/Old/${each}.wav`), 'add Drums'],
          ['Copies/Old', 'Copies/Own', 'Drums/New'],
          'Drums/Old',
        ],
        [['out Drums'], ['Copies/Old', 'Copies/Own'], 'Drums/Old'],
      ],
    },
    {
      what: 'the allowed one has another name in the folder that was named, and the rejected one is out of sight after that',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Mine/Fine', 'add Mine'],
          ['Mine/Fine', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [['out Packs', 'add Mine'], ['Mine/Fine', 'Mine/Own'], 'Packs/Old'],
        [['add Packs'], ['Mine/Fine', 'Mine/Own', 'Packs/Own'], 'Packs/Old'],
      ],
    },
    {
      what: 'the same, where that is rejected by its other name, and the first one allowed, and it has its old name back',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Mine/Fine', 'add Mine', 'reject Mine/Fine'],
          ['Mine/Own', 'Packs/Own'],
          ...['Mine/Fine', 'Packs/Old'],
        ],
        [
          ['allow Packs/Old', 'move Mine/Fine to Mine/Good', 'add Mine'],
          ['Mine/Own', 'Packs/Old', 'Packs/Own'],
          'Mine/Good',
        ],
      ],
    },
    {
      what: 'another one is put in the place of the allowed one, which is found while the rejected one is out of sight',
      files: { ...LIKED, 'Box/New': thuds(11, 13) },
      ...{ first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Kit/Good', 'move Box/New to Mine/Good', 'add Mine'],
          ['Mine/Good', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [['out Packs', 'add Kit'], ['Kit/Good', 'Mine/Good', 'Mine/Own'], 'Packs/Old'],
      ],
    },
    {
      what: 'the allowed one is taken out and moved, and rejected there, and has another name after that',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES, allow: 'Packs/Old' },
      then: [
        [
          ['out Packs', 'move Packs to Else', 'add Else'],
          ['Else/Old', 'Else/Own', 'Mine/Own'],
          'Mine/Good',
        ],
        [['reject Else/Old'], ['Else/Own', 'Mine/Own'], 'Else/Old', 'Mine/Good'],
        [
          ['move Else/Old to Kit/Set', 'add Else', 'add Kit'],
          ['Else/Own', 'Mine/Own'],
          ...['Kit/Set', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'the same, where it is moved alone and the other one is out of the library',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES, allow: 'Packs/Old' },
      then: [
        [
          ['out Mine', 'move Packs/Old to Else/Old', 'add Packs', 'add Else'],
          ['Else/Old', 'Packs/Own'],
          'Mine/Good',
        ],
        [['reject Else/Old'], ['Packs/Own'], 'Else/Old', 'Mine/Good'],
        [
          ['move Else/Old to Kit/Set', 'add Else', 'add Kit'],
          ['Packs/Own'],
          ...['Kit/Set', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'the rejected one comes to where the allowed one lay, which was found at another place before',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES, allow: 'Packs/Old' },
      then: [
        [
          [
            ...['move Packs/Old to Else/Old', 'add Else'],
            ...['move Mine/Good to Packs/Good', 'add Packs'],
          ],
          ['Else/Old', 'Mine/Own', 'Packs/Good', 'Packs/Own'],
          'Mine/Good',
        ],
        [['add Mine'], ['Else/Old', 'Mine/Own', 'Packs/Own'], 'Packs/Good'],
      ],
    },
    {
      what: 'the allowed one gets the name of the rejected one, which is out of sight after that',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES, allow: 'Packs/Old' },
      then: [
        [
          ['move Packs/Old to Packs/Good', 'add Packs'],
          ['Mine/Own', 'Packs/Good', 'Packs/Own'],
          'Mine/Good',
        ],
        [['out Mine'], ['Packs/Good', 'Packs/Own'], 'Mine/Good'],
      ],
    },
    {
      what: 'the disk of the allowed one is away while one more is rejected, which is thrown away after that',
      ...{ files: THREE, first: ['add Packs', 'add Mine'], ...LIKES, allow: 'Packs/Old' },
      then: [
        [
          ['move Packs to Bin/Packs', 'add Loose', 'add Else', 'reject Else/Old'],
          ['Else/Own', 'Loose', 'Mine/Own'],
          ...['Else/Old', 'Mine/Good'],
        ],
        [
          ['move Else/Old to Bin/Old', 'add Else', 'move Bin/Packs to Packs', 'add Packs'],
          ['Else/Own', 'Loose', 'Mine/Own', 'Packs/Old', 'Packs/Own'],
          ...['Else/Old', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'a third one is rejected after that and moved, while the first one is out of sight',
      files: { ...LIKED, 'Copies/Set': thuds(1, 3), 'Copies/Own': thuds(11, 13) },
      ...{ first: ['add Mine', 'add Packs'], out: ['Mine/Good'], allow: 'Packs/Old' },
      isAtOnce: true,
      then: [
        [
          [
            ...['add Copies', 'reject Copies/Set', 'out Mine'],
            ...['move Copies/Set to Mine/Set', 'add Copies'],
          ],
          ['Copies/Own', 'Packs/Old', 'Packs/Own'],
          ...['Copies/Set', 'Mine/Good'],
        ],
      ],
    },
    {
      what: 'the allowed one is moved, and the other one is rejected again before the new place is named',
      ...{ files: LIKED, first: ['add Packs', 'add Mine'], ...LIKES },
      then: [
        [
          ['move Mine/Good to Kit/Good', 'add Mine', 'reject Packs/Old', 'add Kit'],
          ['Kit/Good', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [['out Packs'], ['Kit/Good', 'Mine/Own'], 'Packs/Old'],
      ],
    },
    ...['Low', 'High'].map((part): Two => {
      const [other] = ['Low', 'High'].filter((each) => each !== part)
      const offered = [`Far/${part}`, `Mine/Kit/${other}`, 'Mine/Own'].sort()
      return {
        what: `a part of the allowed one, ${part}, is moved to another folder, and the rejected one is out of sight after that`,
        ...{ files: PARTS, first: ['add Packs', 'add Mine'], ...KITS },
        then: [
          [
            [`move Mine/Kit/${part} to Far/${part}`, 'add Mine', 'add Far'],
            [...offered, 'Packs/Own'],
            'Packs/Kit',
          ],
          [['out Packs'], offered, 'Packs/Kit'],
          [['add Packs'], [...offered, 'Packs/Own'], 'Packs/Kit'],
        ],
      }
    }),
    {
      what: 'a part of the allowed one is moved and has another name, and both are out of sight',
      ...{ files: PARTS, first: ['add Packs', 'add Mine'], ...KITS },
      then: [
        [
          ['out Packs', 'out Mine', 'move Mine/Kit/Low to Far/Soft', 'add Far'],
          ['Far/Soft'],
          'Packs/Kit',
        ],
        [['add Packs'], ['Far/Soft', 'Packs/Own'], 'Packs/Kit'],
      ],
    },
    {
      what: 'a copy of a part of the allowed one is rejected while that is out of sight, which is moved after that',
      files: {
        ...{ 'Packs/Kit/Low/A': thuds(1, 3), 'Packs/Kit/Low/B': thuds(4, 6) },
        ...{ 'Mine/Kit/Low/A': thuds(1, 3), 'Mine/Kit/Low/B': thuds(4, 6) },
        ...{ 'Packs/Kit/High': thuds(7, 9), 'Mine/Kit/High': thuds(7, 9) },
        ...{ 'Else/Drums/A': thuds(1, 3), 'Else/Drums/B': thuds(4, 6), 'Else/Own': thuds(13, 15) },
      },
      ...{ first: ['add Packs', 'add Mine', 'add Else'], ...KITS },
      then: [
        [
          ['out Mine', 'reject Else/Drums', 'out Else', 'out Packs'],
          [],
          ...['Else/Drums', 'Packs/Kit'],
        ],
        [
          ['move Mine/Kit to Far/Kit', 'add Far'],
          ['Far/Kit/High', 'Far/Kit/Low/A', 'Far/Kit/Low/B'],
          ...['Else/Drums', 'Packs/Kit'],
        ],
      ],
    },
    {
      what: 'the allowed one is a copy of all that is left of the rejected one, which is moved while the other is out of sight',
      files: {
        ...{ 'Packs/Kit/Low': thuds(1, 6), 'Packs/Kit/High': thuds(7, 9) },
        ...{ 'Mine/Low': thuds(1, 6), 'Packs/Own': thuds(16, 18), 'Mine/Own': thuds(19, 21) },
      },
      ...{ first: ['add Packs', 'add Mine'], out: ['Packs/Kit', 'Mine/Low'], allow: 'Mine/Low' },
      then: [
        [['move Packs/Kit/High to Bin/High', 'add Packs', 'out Mine'], ['Packs/Own'], 'Packs/Kit'],
        [['move Packs/Kit to Else/Kit', 'add Packs', 'add Else'], ['Packs/Own'], 'Else/Kit'],
        [['add Mine'], ['Mine/Low', 'Mine/Own', 'Packs/Own'], 'Else/Kit'],
      ],
    },
    {
      what: 'both are a series',
      whole: 'series',
      out: ['Drums/Old/Thud 1.wav', 'Copies/Old/Thud 1.wav'],
      allow: 'Copies/Old/Thud #',
      then: [
        [['out Copies'], ['Drums/New'], 'Drums/Old/Thud #'],
        [['out Drums', 'add Copies'], ['Copies/Old', 'Copies/Own'], 'Drums/Old/Thud #'],
        [['add Drums'], ['Copies/Old', 'Copies/Own', 'Drums/New'], 'Drums/Old/Thud #'],
      ],
    },
  ])(
    '$what',
    async ({ files = TWO, first = ['add Drums', 'add Copies'], out, before = [], ...its }) => {
      const { allow = 'Copies/Old', whole = 'folder', then } = its
      const { isAtOnce = false, isOlder = false } = its
      await put(files)
      for (const step of first) await does(step)
      const both = (out ?? ['Drums/Old', 'Copies/Old']).map((path) => join(base, path))
      const also = isAtOnce ? { allow: [join(base, allow)] } : {}
      await say(host, { reject: both, whole, said: 'too soft', ...also })
      for (const step of isAtOnce ? before : [...before, `allow ${allow}`]) await does(step)
      if (isOlder) await keptByEarlier()
      await comesTo(then)
      // What there is none of is not kept as an empty list.
      const kept = (await host.records?.all('rejections')) ?? []
      const lists = kept.flatMap(({ record: { except, twins, lay } }) => [except, twins, lay])
      expect(lists.filter((each) => Array.isArray(each) && each.length === 0)).toEqual([])
    },
  )

  it('is kept as it was beside the allowed one, for as long as each is where it was or out of sight', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put(TWO)
    for (const step of ['add Drums', 'add Copies']) await does(step)
    const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    await does('allow Copies/Old')
    const keep = vi.spyOn(records, 'keep')
    const steps = ['add Loose', 'add Copies', 'out Copies', 'out Loose', 'add Loose', 'out Drums']
    for (const step of steps) await does(step)
    expect(keep).not.toHaveBeenCalled()
  })

  it.each<Omit<Two, 'then' | 'allow'> & { readonly then: readonly string[]; readonly at: string }>([
    {
      what: 'both are moved in the folder that was named',
      files: { 'Music/Old': thuds(1, 3), 'Music/Good': thuds(1, 3), 'Music/Own': thuds(4, 6) },
      ...{ first: ['add Music'], out: ['Music/Old', 'Music/Good'] },
      then: [
        'move Music/Old to Music/Attic/Old',
        'move Music/Good to Music/Else/Good',
        'add Music',
      ],
      at: 'Music/Else/Good',
    },
    {
      what: 'no more than a part of the rejected one is in sight',
      files: {
        ...PACK,
        ...Object.fromEntries(
          Object.entries(PACK).map(([path, its]) => [path.replace('Packs/Acid', 'Mine/Good'), its]),
        ),
      },
      ...{ first: ['add Packs', 'add Mine'], out: ['Packs/Acid', 'Mine/Good'] },
      then: [
        ...['out Packs', 'move Packs/Acid/B to Kit/B', 'add Kit'],
        ...['move Mine/Good to Mine/Else/Good', 'add Mine'],
      ],
      at: 'Mine/Else/Good',
    },
  ])('is kept beside the place where the allowed one is by now: $what', async (row) => {
    const { files = TWO, first = [], out = [], then, at } = row
    await put(files)
    for (const step of first) await does(step)
    const both = out.map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    for (const step of [`allow ${out[1]}`, ...then]) await does(step)
    const kept = (await host.records?.all('rejections')) ?? []
    type Twin = Readonly<Record<'within' | 'id', string>>
    const twins = kept.flatMap(({ record }) => (record.twins ?? []) as unknown as readonly Twin[])
    expect(twins.map(({ within, id }) => join(within, id))).toEqual([join(base, at)])
  })

  it('leaves on offer what they allowed in a pack, once a copy that is rejected after that is out of sight', async () => {
    await put(THREE)
    const steps = ['add Packs', 'add Else', 'reject Packs', 'allow Packs/Old', 'reject Else/Old']
    for (const step of [...steps, 'out Else', 'add Loose']) await does(step)
    expect(await foldersOffered()).toEqual(['Loose', 'Packs/Old'])
    expect([...(await told())].sort()).toEqual([
      aboutAlone('Else/Old'),
      expect.stringMatching(/Packs" .*, but for .*Packs\/Old"/),
    ])
  })

  // Of so many folders it is known again by some: "Thud 17" is one of them, and "Thud 18" is not.
  it.each(thuds(17, 18))(
    'leaves on offer all that they allowed, where one of its many folders, "%s", is rejected elsewhere and out of sight',
    async (one) => {
      const many = (path: string): Files =>
        Object.fromEntries(thuds(1, 45).map((name) => [join(path, name), [name]]))
      await put({ ...many('Packs/All'), ...many('Mine/All'), [`Else/${one}`]: [one] })
      await put({ Loose: claps(1, 1) })
      for (const step of ['add Packs', 'add Mine', 'add Else']) await does(step)
      for (const step of ['reject Packs/All', 'reject Mine/All', 'allow Mine/All']) await does(step)
      for (const step of [`reject Else/${one}`, 'out Else', 'add Loose']) await does(step)
      const { on, out } = await byFolders()
      expect(Object.keys(on).sort()).toEqual(['Loose', ...Object.keys(many('Mine/All')).sort()])
      expect(Object.keys(out).sort()).toEqual(Object.keys(many('Packs/All')).sort())
    },
  )

  it('leaves a series in what they allowed, where the rejected folder is put beside that', async () => {
    await put({ ...DRUMS, Copies: thuds(1, 3), 'Copies/Own': thuds(11, 13) })
    for (const step of ['add Drums', 'add Copies']) await does(step)
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    await say(host, { reject: [join(base, 'Copies/Thud 1.wav')], whole: 'series', said: 'no' })
    await does('allow Copies/Thud #')
    for (const step of ['out Drums', ...moved('Drums/Old', 'Copies/Old').slice(0, 1)]) {
      await does(step)
    }
    await does('add Copies')
    expect(await foldersOffered()).toEqual(['Copies', 'Copies/Own'])
    expect(await told()).toEqual([aboutAlone('Copies/Old')])
  })
})

// What somebody likes in a pack they copy into a folder of their own, and turn down all of the pack.
describe('a folder of which some lies among sounds of theirs as well', () => {
  /** A pack with as many in each of its folders. */
  const pack = (folders: string, each: number): Files =>
    Object.fromEntries(
      [...folders].map((name, at) => [`Packs/Acid/${name}`, thuds(at * each + 1, (at + 1) * each)]),
    )

  interface Mine {
    readonly what: string
    readonly files: Files
    /** Their own folders, with what they took out of the pack and what else there is. */
    readonly mine: Files
  }
  const COPIED: readonly Mine[] = [
    {
      what: 'one of forty-eight, beside six others',
      files: pack('ABCDEFGH', 6),
      mine: { 'Mine/Kicks': ['Thud 1', ...thuds(50, 55)] },
    },
    {
      what: 'one that lies right in the folder which is named, beside one other',
      ...{ files: pack('ABC', 5), mine: { Mine: ['Thud 1', 'Thud 20'] } },
    },
    {
      what: 'one of its three folders, which is called so there as well',
      ...{ files: pack('ABC', 5), mine: { 'Mine/A': thuds(1, 5), 'Mine/Own': thuds(20, 20) } },
    },
    {
      what: 'the larger one of its two folders',
      files: { 'Packs/Acid/A': thuds(1, 5), 'Packs/Acid/B': thuds(6, 8) },
      mine: { 'Mine/A': thuds(1, 5), 'Mine/Own': thuds(20, 20) },
    },
    {
      what: 'three of the five in one folder, beside two others',
      files: pack('ABC', 5),
      mine: { 'Mine/A': [...thuds(1, 3), ...thuds(21, 22)], 'Mine/Own': thuds(20, 20) },
    },
    {
      what: 'two of the three that lie in it, beside nothing else',
      ...{ files: { 'Packs/Acid': thuds(1, 3) }, mine: { 'Mine/Best': thuds(1, 2) } },
    },
    ...[3, 5, 10].map((count) => ({
      what: `${count} of a dozen that lie in no folder in it, beside five others`,
      files: { 'Packs/Acid': thuds(1, 12) },
      mine: { 'Mine/Kicks': [...thuds(1, count), ...thuds(20, 24)] },
    })),
  ]

  it.each(
    COPIED.flatMap((each) => [
      { ...each, isLater: false },
      { ...each, isLater: true, what: `copied after that, ${each.what}` },
    ]),
  )('stays out, and leaves that on offer: $what', async ({ files, mine, isLater }) => {
    const copying = async (): Promise<void> => {
      await put(mine)
      await does('add Mine')
    }
    await put(files)
    await does('add Packs')
    if (!isLater) await copying()
    await say(host, { reject: [join(base, 'Packs/Acid')], whole: 'folder', said: 'too soft' })
    if (isLater) await copying()
    for (const step of ['read Mine', 'out Packs', 'add Packs']) {
      await does(step)
      expect(await offered()).toEqual(Object.values(mine).flat().sort())
      expect(await told()).toEqual([aboutAt('Packs/Acid')])
    }
  })

  it.each<Mine>([
    {
      what: 'one of its three folders, among six others in one of that name',
      ...{ files: pack('ABC', 5), mine: { 'Mine/A': [...thuds(1, 5), ...thuds(20, 25)] } },
    },
    {
      what: 'one of its three folders, among four others in one of another name',
      ...{ files: pack('ABC', 5), mine: { 'Mine/Kicks': [...thuds(1, 5), ...thuds(20, 23)] } },
    },
    ...[
      { which: 'number', ten: thuds(1, 10) },
      { which: 'letter', ten: ['Thud 1', ...thuds(10, 18)] },
    ].map(({ which, ten }) => ({
      what: `the first ten of thirty by each ${which} of their names, among eight others`,
      files: { 'Packs/Acid': thuds(1, 30) },
      mine: { 'Mine/Mix': [...ten, ...thuds(40, 47)] },
    })),
    {
      what: 'five small folders of eight, among ten others',
      files: {
        'Packs/Acid/Big': thuds(1, 24),
        ...Object.fromEntries(
          [...'ABCDEFG'].map((name, at) => [`Packs/Acid/${name}`, thuds(25 + 2 * at, 26 + 2 * at)]),
        ),
      },
      mine: { 'Mine/Mix': [...thuds(25, 34), ...thuds(50, 59)] },
    },
  ])('leaves on offer what is taken out of it while nobody sees it: $what', async (row) => {
    await put(row.files)
    await does('add Packs')
    await say(host, { reject: [join(base, 'Packs/Acid')], whole: 'folder', said: 'too soft' })
    await does('out Packs')
    await put(row.mine)
    for (const step of ['add Mine', 'add Packs']) {
      await does(step)
      expect(await offered()).toEqual(Object.values(row.mine).flat().sort())
      expect(await told()).toEqual([aboutAt('Packs/Acid')])
    }
  })

  it('stays out with what is left in it, where that has a copy elsewhere and the rest is moved away', async () => {
    await put({
      'Packs/Kit/Low': thuds(1, 6),
      'Packs/Kit/High': thuds(7, 9),
      'Far/Low': thuds(1, 6),
    })
    for (const step of ['add Packs', 'add Far', 'reject Packs/Kit']) await does(step)
    await does('move Packs/Kit/High to Else/High')
    for (const step of ['add Packs', 'add Else']) await does(step)
    expect(await foldersOffered()).toEqual(['Else/High', 'Far/Low'])
    expect(await told()).toEqual([aboutAlone('Packs/Kit')])
  })
})

// Where some of its sounds lay all the time is no new place of it, and what they pick out of it is
// theirs. What is left of it is known again all the same, however little that is and whatever comes to it.
describe('a folder that goes elsewhere, or is thrown away, while others have some of its sounds', () => {
  /** What nobody rejected beside it, and in the folder that it goes to. */
  const BESIDE: Files = { 'Packs/Own': claps(1, 5), 'Mine/Own': claps(6, 9) }
  const EIGHT: Files = { 'Packs/Acid': thuds(1, 8) }
  const LOW: Files = { 'Packs/Acid/Low': thuds(1, 6) }
  const THREE_IN_IT: Files = {
    ...LOW,
    ...{ 'Packs/Acid/Mid': thuds(7, 12), 'Packs/Acid/High': thuds(13, 15) },
  }
  const each = (names: readonly string[], from: string, to: string): readonly string[] =>
    names.map((name) => `move ${from}/${name}.wav to ${to}/${name}.wav`)
  const THROWN_AWAY = ['move Packs/Acid to Bin/Acid', 'add Packs']
  const NAMED_THERE_FIRST = ['move Packs/Acid to Mine/Acid', 'add Mine', 'add Packs']
  const NAMED_THERE_LAST = ['move Packs/Acid to Mine/Acid', 'add Packs', 'add Mine']
  const SOUR_IN_ATTIC = ['move Packs/Acid to Attic/Sour', 'add Packs', 'add Attic']
  const LESS_AND_CALLED_SOUR = [
    ...thuds(1, 2).map((name) => `delete Packs/Acid/${name}.wav`),
    'move Packs/Acid to Mine/Sour',
  ]

  interface Goes extends Omit<Partial<Row>, 'left' | 'at'> {
    readonly what: string
    readonly files: Files
    readonly then: readonly string[]
    /** What is out in the end, by the folders that it lies in. All else is on offer. */
    readonly out: Files
    readonly at?: readonly string[]
  }

  it.each<Goes>([
    {
      what: 'two of its sounds are thrown away before it goes',
      files: EIGHT,
      then: [...thuds(1, 2).map((name) => `delete Packs/Acid/${name}.wav`), ...NAMED_THERE_FIRST],
      ...{ out: { 'Mine/Acid': thuds(3, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'two of its sounds are thrown away before, and it has another name where it goes',
      files: EIGHT,
      then: [...LESS_AND_CALLED_SOUR, 'add Packs', 'add Mine'],
      ...{ out: { 'Mine/Sour': thuds(3, 8) }, at: ['Mine/Sour'] },
    },
    {
      // It can be a copy of some of it as well, for as long as nobody knows that it has gone.
      what: 'the same, and where it goes is looked at before anybody knows that it has gone',
      files: EIGHT,
      then: [...LESS_AND_CALLED_SOUR, 'add Mine', 'add Packs'],
      out: {},
    },
    {
      what: 'one of its three folders is thrown away before it goes',
      files: THREE_IN_IT,
      then: ['move Packs/Acid/High to Bin/High', ...NAMED_THERE_FIRST],
      out: { 'Mine/Acid/Low': thuds(1, 6), 'Mine/Acid/Mid': thuds(7, 12) },
      at: ['Mine/Acid'],
    },
    {
      what: 'two of its three folders are copied to a new disk, and the first is taken out',
      files: { ...THREE_IN_IT, 'Disk/Acid/Low': thuds(1, 6), 'Disk/Acid/Mid': thuds(7, 12) },
      then: ['add Disk', 'out Packs'],
      out: { 'Disk/Acid/Low': thuds(1, 6), 'Disk/Acid/Mid': thuds(7, 12) },
      at: ['Disk/Acid'],
    },
    {
      what: 'no more than a series in it is rejected, and two of the five are thrown away before it goes',
      files: { 'Packs/Acid': [...thuds(1, 5), ...claps(11, 13)] },
      ...{ reject: 'Packs/Acid/Thud 3.wav', whole: 'series' },
      then: [...thuds(1, 2).map((name) => `delete Packs/Acid/${name}.wav`), ...NAMED_THERE_FIRST],
      ...{ out: { 'Mine/Acid': thuds(3, 5) }, at: ['Mine/Acid/Thud #'] },
    },
    {
      what: 'most of it lies in another one as well, and they put the rest among theirs',
      files: { 'Packs/Acid': thuds(1, 30), 'Packs/All': thuds(1, 26), 'Packs/Best': thuds(40, 49) },
      then: [...each(thuds(27, 30), 'Packs/Acid', 'Packs/Best'), ...THROWN_AWAY],
      out: {},
    },
    {
      what: 'most of it lies in two others as well, and the rest is in one that comes later',
      files: {
        ...{ 'Packs/Acid': thuds(1, 12), 'Packs/All': thuds(1, 5), 'Packs/More': thuds(6, 10) },
        'Later/New': thuds(11, 20),
      },
      then: [...THROWN_AWAY, 'move Later/New to Packs/New', 'add Packs'],
      out: {},
    },
    {
      what: 'they put a small folder of it among theirs, which is looked at last',
      files: {
        ...{ 'Packs/Acid/Low': thuds(1, 35), 'Packs/Acid/High': thuds(36, 40) },
        ...{ 'Mine/Sweeps': thuds(41, 45), 'Attic/Own': claps(11, 12) },
      },
      first: ['add Packs', 'add Mine', 'add Attic'],
      then: [
        ...each(thuds(36, 40), 'Packs/Acid/High', 'Mine/Sweeps'),
        ...['move Packs/Acid to Attic/Acid', 'add Attic', 'add Packs', 'add Mine'],
      ],
      ...{ out: { 'Attic/Acid/Low': thuds(1, 35) }, at: ['Attic/Acid'] },
    },
    {
      what: 'they put one of its sounds into a new folder',
      files: EIGHT,
      then: [...each(['Thud 1'], 'Packs/Acid', 'Packs/Best'), ...THROWN_AWAY],
      out: {},
    },
    {
      what: 'they put one of its sounds into a new folder, and the rest of it goes elsewhere',
      files: EIGHT,
      then: [...each(['Thud 1'], 'Packs/Acid', 'Packs/Best'), ...NAMED_THERE_LAST],
      ...{ out: { 'Mine/Acid': thuds(2, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'they put three of its sounds into a small folder of theirs',
      files: { ...EIGHT, 'Packs/Best': thuds(40, 41) },
      then: [...each(thuds(1, 3), 'Packs/Acid', 'Packs/Best'), ...THROWN_AWAY],
      out: {},
    },
    {
      what: 'they put two sounds of a folder in it into a new one that is called as that was',
      files: THREE_IN_IT,
      then: [...each(thuds(1, 2), 'Packs/Acid/Low', 'Packs/Low'), ...THROWN_AWAY],
      out: {},
    },
    {
      what: 'they put one sound of it beside one of a folder in it, in a new one that is called as that was',
      files: THREE_IN_IT,
      then: [
        ...each(['Thud 1'], 'Packs/Acid/Low', 'Packs/High'),
        ...each(['Thud 13'], 'Packs/Acid/High', 'Packs/High'),
        ...THROWN_AWAY,
      ],
      out: {},
    },
    {
      what: 'they put the one sound of a folder in it into a new one that is called as that was',
      files: { ...LOW, 'Packs/Acid/High': thuds(7, 7) },
      then: [...each(['Thud 7'], 'Packs/Acid/High', 'Packs/High'), ...THROWN_AWAY],
      out: {},
    },
    {
      what: 'they put three of its sounds beside it in a folder that is new, where it has another name',
      files: { ...EIGHT, 'Attic/Own': claps(11, 12) },
      then: [...each(thuds(1, 3), 'Packs/Acid', 'Attic/Best'), ...SOUR_IN_ATTIC],
      ...{ out: { 'Attic/Sour': thuds(4, 8) }, at: ['Attic/Sour'] },
    },
    {
      what: 'the same in a folder of that one, which has more in it',
      files: { ...EIGHT, 'Attic/Set/Own': claps(11, 12), 'Attic/Loose': claps(20, 39) },
      then: [
        ...each(thuds(1, 3), 'Packs/Acid', 'Attic/Set/Best'),
        ...['move Packs/Acid to Attic/Set/Sour', 'add Packs', 'add Attic'],
      ],
      ...{ out: { 'Attic/Set/Sour': thuds(4, 8) }, at: ['Attic/Set/Sour'] },
    },
    {
      // Nobody can say of this one that it is what is left of it.
      what: 'they put one of its sounds beside it there, and two of theirs into it',
      files: { ...EIGHT, 'Attic/Own': claps(11, 12), 'Later/New': claps(20, 21) },
      then: [
        ...each(['Thud 1'], 'Packs/Acid', 'Attic/Best'),
        ...each(claps(20, 21), 'Later/New', 'Packs/Acid'),
        ...SOUR_IN_ATTIC,
      ],
      out: {},
    },
    {
      what: 'they put a folder in it beside it there, and two of theirs into it',
      files: { ...THREE_IN_IT, 'Attic/Own': claps(11, 14), 'Later/New': claps(20, 21) },
      then: [
        'move Packs/Acid/High to Attic/High',
        ...each(claps(20, 21), 'Later/New', 'Packs/Acid/Low'),
        ...SOUR_IN_ATTIC,
      ],
      out: {},
    },
    {
      what: 'they put most of it into a folder in it, some of theirs into that and beside it, and it goes elsewhere',
      files: { ...EIGHT, 'Later/New': claps(20, 24) },
      then: [
        ...each(thuds(1, 5), 'Packs/Acid', 'Packs/Acid/Good'),
        ...each(claps(20, 20), 'Later/New', 'Packs/Acid/Good'),
        ...each(claps(21, 24), 'Later/New', 'Packs/Acid'),
        ...NAMED_THERE_LAST,
      ],
      out: {
        'Mine/Acid': [...claps(21, 24), ...thuds(6, 8)],
        'Mine/Acid/Good': [...claps(20, 20), ...thuds(1, 5)],
      },
      at: ['Mine/Acid'],
    },
    {
      what: 'others come to the smaller one of its two folders, and it goes elsewhere',
      files: { ...LOW, 'Packs/Acid/High': thuds(7, 10), 'Later/New': claps(20, 26) },
      then: [...each(claps(20, 26), 'Later/New', 'Packs/Acid/High'), ...NAMED_THERE_LAST],
      out: {
        'Mine/Acid/Low': thuds(1, 6),
        'Mine/Acid/High': [...claps(20, 26), ...thuds(7, 10)].sort(),
      },
      at: ['Mine/Acid'],
    },
    {
      what: 'a larger one has all of it',
      files: { ...EIGHT, 'Packs/All': thuds(1, 14) },
      ...{ then: THROWN_AWAY, out: {} },
    },
    {
      what: 'two others have all of it between them',
      files: {
        'Packs/Acid': thuds(1, 12),
        ...{ 'Packs/All': [...thuds(1, 7), ...thuds(20, 24)], 'Packs/More': thuds(8, 19) },
      },
      ...{ then: THROWN_AWAY, out: {} },
    },
    {
      what: 'a larger one has all of it, and it goes elsewhere',
      files: { ...EIGHT, 'Packs/All': thuds(1, 14) },
      then: NAMED_THERE_LAST,
      ...{ out: { 'Mine/Acid': thuds(1, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'there is a copy of it, and it goes elsewhere',
      files: { ...EIGHT, 'Packs/Acid (1)': thuds(1, 8) },
      then: NAMED_THERE_LAST,
      ...{ out: { 'Mine/Acid': thuds(1, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'the folder that they put one of its sounds into gets its name after that',
      files: { ...EIGHT, 'Packs/Best': thuds(50, 53) },
      then: [
        ...[...each(['Thud 1'], 'Packs/Acid', 'Packs/Best'), ...NAMED_THERE_LAST],
        ...['move Packs/Best to Packs/Acid', 'add Packs'],
      ],
      ...{ out: { 'Mine/Acid': thuds(2, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'a new one with its name and one of its sounds comes to where it was',
      files: { ...EIGHT, 'Later/Acid': [...thuds(2, 2), ...thuds(20, 29)] },
      then: [
        ...[...each(['Thud 1'], 'Packs/Acid', 'Packs/Best'), ...NAMED_THERE_LAST],
        ...['move Later/Acid to Packs/Acid', 'add Packs'],
      ],
      ...{ out: { 'Mine/Acid': thuds(2, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'more others come to it than it had, and it gets another name after that',
      files: { ...EIGHT, 'Later/New': thuds(11, 20) },
      then: [
        ...[
          'out Packs',
          'delete Packs/Acid/Thud 1.wav',
          'move Packs/Acid to Mine/Acid',
          'add Mine',
        ],
        ...[...each(thuds(11, 20), 'Later/New', 'Mine/Acid'), 'add Mine'],
        ...['move Mine/Acid to Mine/Sour', 'add Mine'],
      ],
      ...{ out: { 'Mine/Sour': [...thuds(2, 8), ...thuds(11, 20)] }, at: ['Mine/Sour'] },
    },
    {
      what: 'some of it is thrown away twice, and it gets another name each time',
      files: { ...EIGHT, 'Attic/Own': claps(11, 12) },
      first: ['add Packs'],
      then: [
        ...thuds(1, 3).map((name) => `delete Packs/Acid/${name}.wav`),
        ...['move Packs/Acid to Mine/Sour', 'out Packs', 'add Mine'],
        ...thuds(4, 5).map((name) => `delete Mine/Sour/${name}.wav`),
        ...['move Mine/Sour to Attic/Third', 'out Mine', 'add Attic'],
      ],
      ...{ out: { 'Attic/Third': thuds(6, 8) }, at: ['Attic/Third'] },
    },
    {
      what: 'it and all of its folders get other names',
      files: THREE_IN_IT,
      then: [
        ...['Low to Kicks', 'Mid to Snares', 'High to Noise'].map((names) =>
          `move Packs/Acid/${names}`.replace(' to ', ' to Packs/Acid/'),
        ),
        ...['move Packs/Acid to Packs/Sour', 'add Packs'],
      ],
      out: {
        ...{ 'Packs/Sour/Kicks': thuds(1, 6), 'Packs/Sour/Snares': thuds(7, 12) },
        'Packs/Sour/Noise': thuds(13, 15),
      },
      at: ['Packs/Sour'],
    },
    {
      what: 'the one folder that all of it lay in gets another name, and comes to where it was itself',
      files: { 'Packs/Acid/Wav/Low': thuds(1, 6), 'Packs/Acid/Wav/High': thuds(7, 12) },
      then: ['move Packs/Acid/Wav to Packs/Sour', 'add Packs'],
      out: { 'Packs/Sour/Low': thuds(1, 6), 'Packs/Sour/High': thuds(7, 12) },
      at: ['Packs/Sour'],
    },
    {
      what: 'all that lay in its folders is put into a new one, while it is out of the library',
      files: { ...LOW, 'Packs/Acid/High': thuds(7, 9) },
      then: [
        ...['out Packs', ...each(thuds(1, 6), 'Packs/Acid/Low', 'Mine/Sour')],
        ...[...each(thuds(7, 9), 'Packs/Acid/High', 'Mine/Sour'), 'add Mine'],
      ],
      ...{ out: { 'Mine/Sour': thuds(1, 9) }, at: ['Mine/Sour'] },
    },
    {
      what: 'its larger folder gets another name elsewhere, while the rest is out of the library',
      files: { 'Packs/Acid/Low': thuds(1, 5), 'Packs/Acid/High': thuds(6, 8) },
      then: ['out Packs', 'move Packs/Acid/Low to Mine/Bass', 'add Mine', 'add Packs'],
      out: { 'Mine/Bass': thuds(1, 5), 'Packs/Acid/High': thuds(6, 8) },
      at: ['Mine/Bass', 'Packs/Acid'],
    },
    {
      what: 'it gets another name in a folder with fewer others, and more come into that',
      files: { ...LOW, 'Packs/Acid/High': thuds(7, 9), 'Later/New': claps(11, 12) },
      then: [
        ...['move Packs/Acid/Low to Mine/Sour/Kicks', 'move Packs/Acid/High to Mine/Sour/Hats'],
        ...['add Packs', 'add Mine', 'move Later/New to Mine/New', 'add Mine'],
      ],
      out: { 'Mine/Sour/Kicks': thuds(1, 6), 'Mine/Sour/Hats': thuds(7, 9) },
      at: ['Mine/Sour'],
    },
    {
      what: 'it was named by itself, and its one folder gets another name among fewer others',
      files: { 'Acid/Wav': thuds(1, 8), 'Later/New': claps(11, 12) },
      ...{ first: ['add Acid', 'add Mine'], reject: 'Acid' },
      then: [
        ...['move Acid/Wav to Mine/Sour', 'out Acid', 'add Mine'],
        ...['move Later/New to Mine/New', 'add Mine'],
      ],
      ...{ out: { 'Mine/Sour': thuds(1, 8) }, at: ['Mine/Sour'] },
    },
    {
      what: 'most of it is copied into a folder of theirs while it is out of the library',
      files: {
        ...{ 'Packs/Acid/Low': thuds(1, 5), 'Packs/Acid/High': thuds(6, 8) },
        ...{ 'Mine/Kicks': [...thuds(1, 5), 'Thud 40'], 'Mine/Own': claps(6, 8) },
        'Later/New': claps(11, 12),
      },
      first: ['add Packs'],
      then: ['out Packs', 'add Mine', 'add Packs', 'move Later/New to Mine/New', 'add Mine'],
      out: { 'Packs/Acid/Low': thuds(1, 5), 'Packs/Acid/High': thuds(6, 8) },
      at: ['Packs/Acid'],
    },
    {
      what: 'one of its dozen is thrown away and one of theirs put in, and it gets another name',
      files: { 'Packs/Acid': thuds(1, 12), 'Later/New': claps(20, 20) },
      then: [
        ...['delete Packs/Acid/Thud 1.wav', ...each(claps(20, 20), 'Later/New', 'Packs/Acid')],
        ...['move Packs/Acid to Mine/Sour', 'add Packs', 'add Mine'],
      ],
      ...{ out: { 'Mine/Sour': [...thuds(2, 12), ...claps(20, 20)] }, at: ['Mine/Sour'] },
    },
    {
      what: 'three of its eight are thrown away and three of theirs put in, and it goes elsewhere',
      files: { ...EIGHT, 'Later/New': claps(20, 22) },
      then: [
        ...thuds(1, 3).map((name) => `delete Packs/Acid/${name}.wav`),
        ...[...each(claps(20, 22), 'Later/New', 'Packs/Acid'), ...NAMED_THERE_LAST],
      ],
      ...{ out: { 'Mine/Acid': [...thuds(4, 8), ...claps(20, 22)] }, at: ['Mine/Acid'] },
    },
    {
      what: 'it goes elsewhere with one of theirs in it, and a copy of it comes beside it with nothing else',
      files: { ...EIGHT, 'Later/New': claps(20, 20), 'Later/Copy': thuds(1, 8) },
      then: [
        ...[...each(claps(20, 20), 'Later/New', 'Packs/Acid'), 'move Later/Copy to Mine/Fine'],
        ...NAMED_THERE_LAST,
      ],
      ...{ out: { 'Mine/Acid': [...thuds(1, 8), ...claps(20, 20)] }, at: ['Mine/Acid'] },
    },
    {
      what: 'they put one of its sounds beside where it goes, and there it has no folders in it any more',
      files: {
        'Packs/Acid/Low': thuds(1, 3),
        'Packs/Acid/High': thuds(4, 6),
        'Mine/Best': thuds(1, 1),
      },
      then: [
        ...each(thuds(1, 3), 'Packs/Acid/Low', 'Mine/Acid'),
        ...[...each(thuds(4, 6), 'Packs/Acid/High', 'Mine/Acid'), 'add Packs', 'add Mine'],
      ],
      ...{ out: { 'Mine/Acid': thuds(1, 6) }, at: ['Mine/Acid'] },
    },
    {
      // The rest can be anywhere: that a copy of some of it was thrown away says nothing of that.
      what: 'two of its five are in a new one with its name, and copies of two others are thrown away',
      files: { 'Packs/Acid': thuds(1, 5), 'Attic/Best': [...thuds(4, 5), ...claps(20, 21)] },
      first: ['add Packs', 'add Mine', 'add Attic'],
      then: [
        ...[
          'out Packs',
          ...thuds(4, 5).map((name) => `delete Attic/Best/${name}.wav`),
          'add Attic',
        ],
        ...[...each(thuds(1, 2), 'Packs/Acid', 'Mine/Acid'), 'add Mine'],
      ],
      out: {},
    },
    {
      what: 'it is thrown away, and each of two others is a copy of it, one of them with its name',
      files: { ...EIGHT, 'Attic/Fine': thuds(1, 8), 'Mine/Acid': thuds(1, 8) },
      first: ['add Packs', 'add Mine', 'add Attic'],
      ...{ then: THROWN_AWAY, out: { 'Mine/Acid': thuds(1, 8) }, at: ['Mine/Acid'] },
    },
    {
      what: 'it is thrown away, and all of it lies right in the folder around it as well',
      ...{ files: { Kit: thuds(1, 4), 'Kit/Acid': thuds(1, 4) }, first: ['add Kit'] },
      ...{ reject: 'Kit/Acid', then: ['move Kit/Acid to Bin/Acid', 'add Kit'], out: {} },
    },
    {
      // Under another name it keeps together what lay together, and what a folder in it is called says little.
      what: 'they have sorted a folder in it anew for themselves, and called theirs as that, while it is out of the library',
      files: {
        ...{ ...LOW, 'Packs/Acid/High': thuds(7, 8), 'Mine/Low': thuds(1, 2) },
        ...{ 'Mine/Low/One': thuds(3, 4), 'Mine/Low/Two': thuds(5, 6) },
      },
      first: ['add Packs'],
      ...{ then: ['out Packs', 'add Mine'], out: {} },
    },
    {
      what: 'two others with its name are named while it is out of the library, and one of them has all of it',
      files: {
        ...{ ...EIGHT, 'Attic/Longer/Acid': thuds(1, 7) },
        ...{ 'Attic/Acid': thuds(1, 7), 'Attic/Acid/Best': thuds(8, 8) },
      },
      first: ['add Packs'],
      then: ['out Packs', 'add Attic'],
      out: { 'Attic/Acid': thuds(1, 7), 'Attic/Acid/Best': thuds(8, 8) },
      at: ['Attic/Acid'],
    },
    ...[
      ['add Mine', 'add Attic'],
      ['add Attic', 'add Mine'],
    ].map((then): Goes => {
      return {
        what: `two others are just like it, and nobody can tell which it is by now, whichever came last: ${then[1]}`,
        files: { ...EIGHT, 'Mine/Set': thuds(1, 8), 'Attic/Fine': thuds(1, 8) },
        first: ['add Packs'],
        then: [...then, ...THROWN_AWAY],
        ...{ out: { 'Attic/Fine': thuds(1, 8) }, at: ['Attic/Fine'] },
      }
    }),
    {
      what: 'one of its five is thrown away, and it goes with all that is around it to the very place where a copy of it lay, which another program sees first',
      files: {
        ...{ 'Packs/Acid': thuds(1, 5), 'Packs/Own': claps(1, 20) },
        'Attic/Acid': thuds(1, 5),
      },
      first: ['add Packs', 'add Attic'],
      then: [
        ...['out Attic', 'move Attic to Bin/Attic', 'delete Packs/Acid/Thud 5.wav'],
        ...['move Packs to Attic', 'read Attic'],
      ],
      ...{ out: { 'Attic/Acid': thuds(1, 4) }, at: ['Attic/Acid'] },
    },
    {
      what: 'a copy of it is thrown away, and most of it comes to the very place where that was',
      files: { ...EIGHT, 'Mine/Sour': thuds(1, 8) },
      then: [
        ...['move Mine/Sour to Bin/Sour', 'add Mine', ...LESS_AND_CALLED_SOUR],
        ...['add Packs', 'add Mine'],
      ],
      ...{ out: { 'Mine/Sour': thuds(3, 8) }, at: ['Mine/Sour'] },
    },
    {
      what: 'one of theirs with its name has most of it and more, and loses that before it is out of the library',
      files: { ...EIGHT, 'Later/Acid': [...thuds(1, 5), ...claps(20, 25)] },
      then: [
        ...['move Later/Acid to Mine/Acid', 'add Mine'],
        ...claps(20, 25).map((name) => `delete Mine/Acid/${name}.wav`),
        ...['add Mine', 'out Packs'],
      ],
      out: {},
    },
    {
      what: 'all of it is copied to one of theirs that has more in it before it is out of the library',
      files: { ...EIGHT, 'Later/Sour': [...thuds(1, 8), ...claps(20, 23)] },
      then: ['move Later/Sour to Mine/Sour', 'add Mine', 'out Packs'],
      out: {},
    },
    {
      what: 'it goes to where a copy of it lay before, and nothing else lies there',
      files: { ...EIGHT, 'Mine/Good and old': thuds(1, 8), 'Mine/Own': [] },
      then: ['move Packs/Acid to Mine/Sour', 'add Mine', 'add Packs'],
      ...{ out: { 'Mine/Sour': thuds(1, 8) }, at: ['Mine/Sour'] },
    },
    {
      what: 'two copies of it lie side by side in the folder that was named, which they allowed',
      files: {
        ...{ 'Packs/Acid': thuds(1, 3), 'Packs/Good': thuds(1, 3), 'Packs/Fine': thuds(1, 3) },
      },
      then: ['allow Packs', ...THROWN_AWAY],
      out: {},
    },
  ])('is out where it lies, and nothing else is: $what', async (row) => {
    const {
      files,
      first = ['add Packs', 'add Mine'],
      reject = 'Packs/Acid',
      whole = 'folder',
    } = row
    await put({ ...BESIDE, ...files })
    for (const step of first) await does(step)
    await say(host, { reject: [join(base, reject)], whole, said: 'too soft' })
    for (const step of row.then) await does(step)
    const { out } = await byFolders()
    for (const names of Object.values(out)) names.sort()
    const wanted = Object.entries(row.out).map(([folder, names]) => [folder, [...names].sort()])
    expect(out).toEqual(Object.fromEntries(wanted))
    expect([...(await told())].sort()).toEqual((row.at ?? [reject]).map(aboutAlone))
  })
})

// Once it is found elsewhere nobody can look at the place where it lay before, until that is named again.
describe('a folder that lay elsewhere before', () => {
  /** What is put at the place that it has left. */
  const SPARE: Files = { 'Spare/Old': thuds(1, 3) }
  const KEYS: Files = {
    ...{ 'Music/Keys/Old': thuds(1, 3), 'Music/Keys/New': thuds(4, 6) },
    'Music/Drums': thuds(7, 9),
  }

  it.each<Omit<Row, 'whole' | 'at'> & { readonly at: readonly string[] }>([
    {
      what: 'has something in it allowed, and one in it is named in its place then',
      ...{ files: KEYS, first: ['add Music'], reject: 'Music' },
      then: [
        ...anew('Music', 'Place/Music'),
        ...['allow Place/Music/Keys/Old', 'add Place/Music/Keys', 'out Place/Music'],
      ],
      ...{ left: thuds(1, 3), at: ['Place/Music'] },
    },
    {
      what: 'has something in it allowed, and is moved once more',
      ...{ files: KEYS, first: ['add Music'], reject: 'Music' },
      then: [
        ...anew('Music', 'Place/Music'),
        ...['allow Place/Music/Keys/Old', ...anew('Place/Music', 'Other/Music')],
      ],
      ...{ left: thuds(1, 3), at: ['Other/Music'] },
    },
    {
      what: 'has something in it allowed, and a copy of it lies at the first place still',
      files: { ...DRUMS, 'Kit/Old': thuds(1, 3), 'Kit/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: ['out Drums', 'add Kit', 'allow Kit/Old/Thud 1.wav', 'out Kit', 'add Drums'],
      ...{ left: ['Thud 1', ...thuds(4, 6)], at: ['Drums/Old'] },
    },
    {
      what: 'is allowed, and a copy of it lies at the first place still',
      files: { ...DRUMS, 'Kit/Old': thuds(1, 3), 'Kit/New': thuds(4, 6) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: ['out Drums', 'add Kit', 'allow Kit/Old', 'out Kit', 'add Drums'],
      ...{ left: thuds(1, 6), at: [] },
    },
    {
      what: 'is rejected once more in other words, and a copy of it comes to the first place',
      ...{ files: { ...DRUMS, ...SPARE }, first: ['add Drums'], reject: 'Drums/Old' },
      then: [...anew('Drums', 'Kit'), 'reject Kit/Old', 'move Spare to Drums', 'add Drums'],
      ...{ left: thuds(4, 6), at: ['Drums/Old', 'Kit/Old'] },
    },
    {
      what: 'has a copy that comes to the first place, and that is taken out, moved and named then',
      ...{ files: { ...DRUMS, ...SPARE }, first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...[...anew('Drums', 'Kit'), 'move Spare to Drums', 'add Drums'],
        ...anew('Drums', 'Toms'),
      ],
      ...{ left: thuds(4, 6), at: ['Kit/Old', 'Toms/Old'] },
    },
    {
      what: 'has a copy that comes to the first place, which is allowed',
      ...{ files: { ...DRUMS, ...SPARE }, first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...[...anew('Drums', 'Kit'), 'move Spare to Drums', 'read Drums', 'allow Drums/Old'],
        ...['out Drums', 'add Drums'],
      ],
      ...{ left: thuds(1, 6), at: ['Kit/Old'] },
    },
    {
      what: 'has another one at the first place then, with one of its sounds among others',
      files: { ...DRUMS, 'Else/Old': ['Thud 1', ...thuds(20, 29)] },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [...anew('Drums', 'Kit'), 'move Else to Drums', 'add Drums'],
      ...{ left: ['Thud 1', ...thuds(20, 29), ...thuds(4, 6)], at: ['Kit/Old'] },
    },
    {
      what: 'is not at the first place when that is named again, and a copy comes there after that',
      ...{ files: { ...DRUMS, ...SPARE, 'Else/New': claps(1, 1) }, first: ['add Drums'] },
      reject: 'Drums/Old',
      then: [
        ...[...anew('Drums', 'Kit'), 'move Else to Drums', 'add Drums'],
        ...['move Spare/Old to Drums/Old', 'add Drums'],
      ],
      ...{ left: thuds(1, 6), at: ['Kit/Old'] },
    },
    {
      what: 'has a copy on offer in a folder that was named, and has another name once it is named again',
      files: { 'Everything/Else/Full/Kicks': thuds(1, 3), 'Sampler/Kicks': thuds(1, 3) },
      ...{ first: ['add Everything', 'add Sampler'], reject: 'Sampler/Kicks' },
      then: anew('Sampler', 'Tools'),
      ...{ left: thuds(1, 3), at: ['Tools/Kicks'] },
    },
    {
      what: 'is named by a part of it alone then, and is not at the first place when that is named again',
      files: {
        ...{ 'Drums/Old': thuds(1, 2), 'Drums/New': thuds(3, 6) },
        ...{ 'Spare/Old': thuds(1, 2), 'Else/Low': thuds(9, 9) },
      },
      ...{ first: ['add Drums'], reject: 'Drums' },
      then: [
        ...[...anew('Drums', 'Kit'), 'out Kit', ...moved('Kit/New', 'Toms/New')],
        ...['move Else to Drums', 'add Drums', 'move Spare/Old to Drums/Old', 'add Drums'],
      ],
      ...{ left: [...thuds(1, 2), ...thuds(9, 9)], at: ['Toms/New'] },
    },
    {
      what: 'is moved from one folder of the library into another one, and most of it goes on from there',
      files: {
        'Drums/Old': thuds(1, 5),
        'Drums/New': thuds(6, 6),
        Keys: thuds(7, 8),
        Loose: thuds(9, 9),
      },
      ...{ first: ['add Drums', 'add Keys'], reject: 'Drums/Old' },
      then: [
        ...['move Drums/Old to Keys/Old', 'add Keys', 'add Drums'],
        ...[1, 2, 3].map((each) => `move Keys/Old/Thud ${each}.wav to Loose/Thud ${each}.wav`),
        ...['add Loose', 'add Keys'],
      ],
      ...{ left: [...thuds(1, 3), ...thuds(6, 9)], at: ['Keys/Old'] },
    },
    {
      what: 'comes back into another one at its first place, and all that lies there is named then',
      ...{ files: { ...KETTLE, Else: thuds(9, 9) }, first: ['add Kettle'], reject: 'Kettle' },
      then: [
        ...[...anew('Kettle', 'Tmp'), ...anew('Tmp', 'Kettle/Pots')],
        ...['move Else to Kettle/Else', 'add Kettle'],
      ],
      ...{ left: thuds(9, 9), at: ['Kettle/Pots'] },
    },
    {
      what: 'comes back to where the one around it lay, and has one in it at its first place then',
      files: { 'Music/Drums/Drums': thuds(1, 3), 'Music/Drums/Low': thuds(4, 4) },
      ...{ first: ['add Music/Drums'], reject: 'Music/Drums' },
      then: [
        ...[...anew('Music/Drums', 'Kit'), 'out Kit', 'move Music to Bin'],
        ...moved('Kit', 'Music'),
      ],
      ...{ left: [], at: ['Music'] },
    },
    {
      what: 'is named by a part of it alone, has another name, and is named as a whole again',
      ...{ files: DRUMS, first: ['add Drums'], reject: 'Drums' },
      then: [
        ...['out Drums', 'add Drums/Old', 'out Drums/Old', 'move Drums to Kit', 'add Kit/Old'],
        ...['out Kit/Old', 'add Kit'],
      ],
      ...{ left: [], at: ['Kit'] },
    },
    {
      what: 'gets others in it there and loses all that it had, and has another name after that',
      files: { ...DRUMS, Loose: thuds(11, 15) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...['out Drums', ...moved('Drums/Old', 'Kit/Old')],
        ...thuds(11, 15).map((each) => `move Loose/${each}.wav to Kit/Old/${each}.wav`),
        ...['add Kit/Old', 'out Kit/Old'],
        ...thuds(1, 3).map((each) => `delete Kit/Old/${each}.wav`),
        ...moved('Kit/Old', 'Box/Sour'),
      ],
      ...{ left: [], at: ['Box/Sour'] },
    },
    {
      what: 'gets others in it there and keeps one of its own, and has another name after that',
      files: { 'Drums/Old': thuds(1, 4), Loose: thuds(11, 13) },
      ...{ first: ['add Drums'], reject: 'Drums/Old' },
      then: [
        ...thuds(1, 3).map((each) => `delete Drums/Old/${each}.wav`),
        ...thuds(11, 13).map((each) => `move Loose/${each}.wav to Drums/Old/${each}.wav`),
        ...['add Drums', 'out Drums', 'move Drums/Old to Kit/Sour', 'add Kit'],
      ],
      ...{ left: [], at: ['Kit/Sour'] },
    },
  ])('$what', async ({ files, first, reject, then, left, at }) => {
    await put(files)
    for (const step of first) await does(step)
    await say(host, { reject: [join(base, reject)], whole: 'folder', said: 'too soft' })
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    expect([...(await told())].sort()).toEqual(at.map(aboutAt))
  })

  it('is out at the first place as well where a copy comes there, and no more than one record can be written', async () => {
    const records = memoryRecords()
    const { keep } = records
    host = { ...host, records }
    await put({ ...DRUMS, ...SPARE })
    for (const step of ['add Drums', 'reject Drums/Old', ...anew('Drums', 'Kit')]) await does(step)
    await does('move Spare to Drums')
    vi.spyOn(records, 'keep')
      .mockImplementationOnce(keep)
      .mockRejectedValueOnce(new Error('the disk is full'))
    expect(await does('add Drums')).toContain('the disk is full')
    expect(await offered()).toEqual(thuds(4, 6))
  })

  it('is out in both places where both were rejected in one sentence, and one is moved while that is taken out', async () => {
    await put({ ...DRUMS, 'Copies/Old': thuds(1, 3) })
    for (const step of ['add Drums', 'add Copies']) await does(step)
    const both = ['Drums/Old', 'Copies/Old'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    for (const step of anew('Copies', 'Spare')) await does(step)
    expect(await offered()).toEqual(thuds(4, 6))
    expect([...(await told())].sort()).toEqual(['Drums/Old', 'Spare/Old'].map(aboutAt))
  })
})

// What is said of that part says nothing of the rest, which can be anywhere.
describe('a folder that was moved away', () => {
  const FILES: Files = {
    ...{ 'Packs/Old': thuds(1, 3), 'Packs/Own': thuds(4, 6), 'Kit/Own': thuds(7, 9) },
    ...{ 'Box/New': thuds(11, 13), Loose: claps(1, 1) },
  }

  interface Away {
    readonly what: string
    readonly files?: Files
    readonly then: readonly Then[]
  }

  const COPIED: Files = { ...FILES, 'More/Old': thuds(1, 3), 'More/Own': claps(2, 4) }
  const SEEN_BESIDE_IT = ['add More', 'add Packs']
  /** The library itself knows where that folder is, and what was a copy in it still is one. */
  const WITH_ITS_FOLDER: readonly Away[] = [
    {
      what: 'is not taken for a copy of it that has gone elsewhere before with the folder around that',
      then: [
        [
          [...SEEN_BESIDE_IT, ...moved('More', 'Mine')],
          ['Mine/Old', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [anew('Packs', 'Else'), ['Else/Own', 'Mine/Old', 'Mine/Own'], 'Else/Old'],
      ],
    },
    {
      what: 'is not taken for that copy where it goes by itself and has another name',
      then: [
        [
          [...SEEN_BESIDE_IT, ...moved('More', 'Mine'), 'move Packs/Old to Else/Sour'],
          ['Mine/Old', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [['add Packs', 'add Else'], ['Mine/Old', 'Mine/Own', 'Packs/Own'], 'Else/Sour'],
      ],
    },
    {
      what: 'is not taken for that copy where this one goes while it is out of sight',
      then: [
        [[...SEEN_BESIDE_IT, 'out Packs', ...moved('More', 'Mine')], ['Mine/Own'], 'Mine/Old'],
        [['move Packs to Else', 'add Else'], ['Else/Own', 'Mine/Old', 'Mine/Own'], 'Else/Old'],
      ],
    },
    {
      what: 'is where it was, and not in a copy of it that has gone elsewhere while nobody saw it',
      then: [
        [
          [...SEEN_BESIDE_IT, 'out Packs', ...moved('More', 'Mine'), 'add Packs'],
          ['Mine/Old', 'Mine/Own', 'Packs/Own'],
          'Packs/Old',
        ],
      ],
    },
  ]

  /** Nobody can say of what lies where it lay before that it is not this very one, until somebody looks where this one was. */
  const IN_KIT = ['out Packs', 'move Packs/Old to Kit/Old', 'add Kit']
  const BACK: readonly Away[] = [
    {
      what: 'is out where it lies, where a copy stood in for it while the folder that it was in was taken out',
      then: [
        [
          [...SEEN_BESIDE_IT, 'move Packs/Old to Else/Sour', 'add Packs'],
          ['More/Own', 'Packs/Own'],
          'More/Old',
        ],
        [['out Packs', 'add Else'], ['More/Old', 'More/Own'], 'Else/Sour'],
      ],
    },
    {
      what: 'has gone back, and no copy of it is out once somebody looks where it was in the meantime',
      files: { ...COPIED, 'Copies/Old': thuds(1, 3) },
      then: [
        [[...SEEN_BESIDE_IT, ...IN_KIT], ['Kit/Own', 'More/Old', 'More/Own'], 'Kit/Old'],
        [
          ['move Kit/Old to Packs/Old', 'add Packs', 'add Loose'],
          ['Kit/Own', 'Loose', 'More/Old', 'More/Own', 'Packs/Own'],
          ...['Kit/Old', 'Packs/Old'],
        ],
        [
          ['add Kit', 'add Copies'],
          ['Copies/Old', 'Kit/Own', 'Loose', 'More/Old', 'More/Own', 'Packs/Own'],
          'Packs/Old',
        ],
      ],
    },
    {
      what: 'has gone back and on from there, and no copy of it is out after that',
      then: [
        [
          [
            ...[...SEEN_BESIDE_IT, ...IN_KIT, 'move Kit/Old to Packs/Old', 'add Packs'],
            ...['out Packs', 'move Packs/Old to Else/Old', 'add Else'],
          ],
          ['Kit/Own', 'More/Old', 'More/Own'],
          ...['Else/Old', 'Kit/Old'],
        ],
        [['add Kit'], ['Kit/Own', 'More/Old', 'More/Own'], 'Else/Old'],
      ],
    },
    {
      what: 'has not gone back, so that what lies there is a copy, and each of the two goes its own way',
      files: { ...FILES, 'Spare/Old': thuds(1, 3) },
      then: [
        [
          [...IN_KIT, 'move Spare/Old to Packs/Old', 'add Packs', 'add Kit'],
          ['Kit/Own', 'Packs/Own'],
          ...['Kit/Old', 'Packs/Old'],
        ],
        [
          ['move Kit/Old to Else/Sour', 'add Else', 'add Kit'],
          ['Kit/Own', 'Packs/Own'],
          ...['Else/Sour', 'Packs/Old'],
        ],
      ],
    },
    {
      what: 'is allowed where it was in the meantime, and stays out where it lay before',
      files: { ...FILES, 'Spare/Old': thuds(1, 3) },
      then: [
        [
          [...IN_KIT, 'move Spare/Old to Packs/Old', 'add Packs', 'allow Kit/Old'],
          ['Kit/Old', 'Kit/Own', 'Packs/Own'],
          'Packs/Old',
        ],
        [['add Kit', 'add Packs'], ['Kit/Old', 'Kit/Own', 'Packs/Own'], 'Packs/Old'],
      ],
    },
  ]

  it.each<Away>([
    {
      what: 'is known again where it lies, also where another one was put in its place before anybody saw that',
      then: [
        [
          ['move Packs/Old to Else/Old', 'move Box/New to Packs/Old', 'add Packs'],
          ['Packs/Own'],
          'Packs/Old',
        ],
        [['add Loose', 'add Packs'], ['Loose', 'Packs/Own'], 'Packs/Old'],
        [['add Else'], ['Loose', 'Packs/Old', 'Packs/Own'], 'Else/Old'],
      ],
    },
    {
      what: 'is known again where it lies, also where another one was put in its place once it was gone',
      then: [
        [['move Packs/Old to Else/Old', 'add Packs'], ['Packs/Own'], 'Packs/Old'],
        [['move Box/New to Packs/Old', 'add Packs'], ['Packs/Own'], 'Packs/Old'],
        [['out Packs', 'add Else', 'add Packs'], ['Packs/Old', 'Packs/Own'], 'Else/Old'],
      ],
    },
    ...['Old', 'Good'].map((name): Away => {
      return {
        what: `stays where it was found, with a copy of it that is named after that and is called "${name}"`,
        files: { ...FILES, [`More/${name}`]: thuds(1, 3) },
        then: [
          [
            ['add Kit', 'out Packs', 'move Packs/Old to Kit/Old', 'add Kit'],
            ['Kit/Own'],
            'Kit/Old',
          ],
          [['add More'], ['Kit/Own', `More/${name}`], 'Kit/Old'],
          [['add Packs'], ['Kit/Own', `More/${name}`, 'Packs/Own'], 'Kit/Old'],
        ],
      }
    }),
    ...[...WITH_ITS_FOLDER, ...BACK].map((each): Away => ({ files: COPIED, ...each })),
  ])('$what', async ({ files = FILES, then }) => {
    await put(files)
    for (const step of ['add Packs', 'reject Packs/Old']) await does(step)
    await comesTo(then)
  })
})

describe('a folder of which no more than a part is in the library', () => {
  const APART = ['out Drums', ...moved('Drums/New', 'Kit/New')]
  const PIECES: Files = { ...DRUMS, Drums: thuds(7, 7), Keys: thuds(10, 14) }

  it.each<Omit<Row, 'whole' | 'at' | 'first' | 'reject'> & { readonly at: readonly string[] }>([
    {
      what: 'stays out where that part is allowed, and the rest is named again',
      ...{ files: DRUMS, then: [...APART, 'allow Kit/New', 'add Drums'] },
      ...{ left: thuds(4, 6), at: ['Drums'] },
    },
    {
      what: 'has that part in it, which was allowed, where all of it is together again',
      files: DRUMS,
      then: [
        ...[...APART, 'allow Kit/New', 'out Kit/New'],
        ...moved('Kit/New', 'Drums/New').slice(0, 1),
        'add Drums',
      ],
      ...{ left: thuds(4, 6), at: ['Drums'] },
    },
    {
      what: 'stays out where something in that part is allowed, and the rest is named again',
      ...{ files: DRUMS, then: [...APART, 'allow Kit/New/Thud 4.wav', 'out Kit/New', 'add Drums'] },
      ...{ left: [], at: ['Drums'] },
    },
    {
      what: 'has in it what was allowed in that part, where all of it is together again',
      files: DRUMS,
      then: [
        ...[...APART, 'allow Kit/New/Thud 4.wav', 'out Kit/New'],
        ...moved('Kit/New', 'Drums/New').slice(0, 1),
        'add Drums',
      ],
      ...{ left: thuds(4, 4), at: ['Drums'] },
    },
    {
      what: 'has a folder in it that was allowed in that part, and which has another name once all is together again',
      files: { 'Drums/Old': thuds(1, 3), 'Drums/New/A': thuds(4, 6), 'Drums/New/B': thuds(7, 9) },
      then: [
        ...[...APART, 'allow Kit/New/A', 'out Kit/New', 'move Kit/New to Drums/New'],
        ...['move Drums/New/A to Drums/New/Else', 'add Drums'],
      ],
      ...{ left: thuds(4, 6), at: ['Drums'] },
    },
    {
      what: 'stays out where that part is rejected in other words, and the rest is named again',
      ...{ files: DRUMS, then: [...APART, 'reject Kit/New', 'add Drums'] },
      ...{ left: [], at: ['Drums', 'Kit/New'] },
    },
    {
      what: 'stays out but for that part where that is rejected in other words and allowed then',
      ...{ files: DRUMS, then: [...APART, 'reject Kit/New', 'allow Kit/New', 'add Drums'] },
      ...{ left: thuds(4, 6), at: ['Drums'] },
    },
    ...['Kit/New', 'Attic/New'].map((part) => ({
      what: `has what was allowed in that part, which was rejected by itself as well and is ${part} now`,
      files: DRUMS,
      then: [
        ...['reject Drums/New', 'out Drums', ...moved('Drums/New', part)],
        ...[`allow ${part}/Thud 4.wav`, `out ${part}`, `move ${part} to Drums/New`, 'add Drums'],
      ],
      ...{ left: thuds(4, 4), at: ['Drums', 'Drums/New'] },
    })),
    {
      what: 'goes along with one in it that was named as well, and is named first where they are now',
      ...{ files: DRUMS, then: ['add Drums/New', 'move Drums to Kit', 'add Kit/New'] },
      ...{ left: [], at: ['Kit/New'] },
    },
    {
      what: 'is all of it out where one in it was named as well, and is named first where they are now',
      ...{ files: DRUMS, then: ['add Drums/New', 'move Drums to Kit', 'add Kit/New', 'add Kit'] },
      ...{ left: [], at: ['Kit'] },
    },
    {
      what: 'is all of it out where all that is in it lies in one folder, which is named first',
      files: { 'Drums/Old': thuds(1, 6) },
      then: ['out Drums', 'move Drums to Music/Drums', 'add Music/Drums/Old', 'add Music'],
      ...{ left: [], at: ['Music/Drums'] },
    },
    {
      what: 'is out in half of one in it, where that is called as it was',
      files: { 'Drums/Old': thuds(1, 4), 'Drums/New': thuds(5, 8) },
      then: [
        ...['out Drums', ...thuds(3, 4).map((each) => `delete Drums/Old/${each}.wav`)],
        ...moved('Drums/Old', 'Kit/Old'),
      ],
      ...{ left: [], at: ['Kit/Old'] },
    },
    {
      what: 'is out in that part but for the one sound that they allowed in it before',
      ...{ files: DRUMS, then: ['allow Drums/New/Thud 4.wav', ...APART] },
      ...{ left: thuds(4, 4), at: ['Kit/New'] },
    },
    {
      what: 'is not taken for another one that some of it is moved into, once something in it was allowed',
      files: PIECES,
      then: [
        ...['out Drums', 'add Drums/New', 'allow Drums/New'],
        ...['move Drums/Old to Keys/Old', 'add Keys', 'allow Keys', 'add Drums'],
      ],
      ...{ left: [...thuds(1, 6), ...thuds(10, 14)].sort(), at: ['Drums'] },
    },
    {
      what: 'has that part rejected by itself, which never lay where all of it did',
      files: { ...DRUMS, Else: thuds(4, 6) },
      then: [
        ...[...anew('Drums', 'Kit'), 'out Kit', ...moved('Kit/New', 'Toms/New')],
        ...['reject Toms/New', ...moved('Else', 'Drums')],
      ],
      ...{ left: [], at: ['Drums', 'Toms/New', 'Toms/New'] },
    },
    {
      what: 'is out at the place where it lay before as well, where a copy of that part comes to that',
      files: { ...DRUMS, Else: thuds(4, 6) },
      then: [
        ...[...anew('Drums', 'Kit'), 'out Kit', ...moved('Kit/New', 'Toms/New')],
        ...['move Else to Drums/New', 'add Drums'],
      ],
      ...{ left: [], at: ['Drums', 'Toms/New'] },
    },
  ])('$what', async ({ files, then, left, at }) => {
    await put(files)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums')], whole: 'folder', said: 'too soft' })
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    expect([...(await told())].sort()).toEqual(at.map(aboutAt))
  })

  /** What is on offer, and where it is told to lie. */
  type Seen = Pick<Row, 'left'> & { readonly at: readonly string[] }
  const FIVE: Files = Object.fromEntries(
    [...'ABCDE'].map((name, at) => [`Packs/Acid/${name}`, thuds(2 * at + 1, 2 * at + 2)]),
  )
  const OWN: Files = { 'Mine/Own': thuds(20, 20) }

  it.each<{
    readonly what: string
    readonly files: Files
    /** What is moved while the pack is out of the library. */
    readonly goes: Readonly<Record<string, string>>
    readonly then: Seen
    /** Once the rest of it is named again. */
    readonly back: Seen
  }>([
    {
      what: 'one of its five folders lies beside a sound of theirs',
      ...{ files: { ...FIVE, ...OWN }, goes: { 'Packs/Acid/B': 'Mine/B' } },
      then: { left: thuds(20, 20), at: ['Mine/B'] },
      back: { left: ['Thud 20', ...thuds(3, 4)], at: ['Packs/Acid'] },
    },
    {
      what: 'one of its five folders lies where nothing else does',
      ...{ files: FIVE, goes: { 'Packs/Acid/B': 'Mine/B' } },
      then: { left: [], at: ['Mine/B'] },
      back: { left: thuds(3, 4), at: ['Packs/Acid'] },
    },
    {
      what: 'half of it lies in a folder of its name',
      files: { 'Packs/Acid': thuds(1, 4), 'Packs/Acid/Low': thuds(5, 8), ...OWN },
      goes: { 'Packs/Acid/Low': 'Mine/Acid/Low' },
      then: { left: thuds(20, 20), at: ['Mine/Acid/Low'] },
      back: { left: ['Thud 20', ...thuds(5, 8)], at: ['Packs/Acid'] },
    },
    {
      what: 'most of its folders lie in one of its name',
      files: { ...FIVE, ...OWN },
      goes: Object.fromEntries(
        [...'ABC'].map((each) => [`Packs/Acid/${each}`, `Mine/Acid/${each}`]),
      ),
      then: { left: thuds(20, 20), at: ['Mine/Acid'] },
      back: { left: thuds(20, 20), at: ['Mine/Acid', 'Packs/Acid'] },
    },
    {
      what: 'two of its folders lie beside each other, so that nobody can say which one it is',
      files: { ...FIVE, ...OWN },
      goes: { 'Packs/Acid/A': 'Mine/A', 'Packs/Acid/B': 'Mine/B' },
      then: { left: [...thuds(1, 2), 'Thud 20', ...thuds(3, 4)], at: ['Packs/Acid'] },
      back: { left: [...thuds(1, 2), 'Thud 20', ...thuds(3, 4)], at: ['Packs/Acid'] },
    },
  ])('is known by that one for as long as nobody sees the rest: $what', async (row) => {
    await put(row.files)
    await does('add Packs')
    await say(host, { reject: [join(base, 'Packs/Acid')], whole: 'folder', said: 'too soft' })
    await does('out Packs')
    for (const [from, to] of Object.entries(row.goes)) await does(`move ${from} to ${to}`)
    for (const [step, { left, at }] of [
      ['add Mine', row.then],
      ['add Packs', row.back],
    ] as const) {
      await does(step)
      expect(await offered()).toEqual(left)
      expect([...(await told())].sort()).toEqual(at.map(aboutAt))
    }
  })

  it.each([
    { what: 'where it is called as it was', name: 'B', root: 'Kit' },
    { what: 'where it has another name', name: 'Bee', root: 'Kit/Bee' },
  ])('stays out in that one, and not in a copy of it: $what', async ({ name, root }) => {
    await put({ ...FIVE, ...OWN, 'Mine/B': thuds(3, 4), Loose: claps(1, 1) })
    await does('add Packs')
    await say(host, { reject: [join(base, 'Packs/Acid')], whole: 'folder', said: 'too soft' })
    const steps = ['out Packs', `move Packs/Acid/B to Kit/${name}`, `add ${root}`, 'add Mine']
    const again = [`out ${root}`, 'add Loose', `add ${root}`, 'out Loose']
    for (const [at, then] of [
      ['Kit', steps],
      ['Kit', again],
      ['Box', moved(root, root.replace('Kit', 'Box'))],
    ] as const) {
      for (const step of then) await does(step)
      expect(await foldersOffered()).toEqual(['Mine/B', 'Mine/Own'])
      expect(await told()).toEqual([aboutAt(`${at}/${name}`)])
    }
  })

  it('takes along what lies beside a copy of one in it, for as long as nobody sees the rest', async () => {
    await put({ 'Packs/Acid/Low': thuds(1, 5), 'Packs/Acid/High': thuds(6, 15) })
    await does('add Packs')
    await say(host, { reject: [join(base, 'Packs/Acid')], whole: 'folder', said: 'too soft' })
    await does('out Packs')
    await put({ 'Mine/Low': [...thuds(1, 5), ...thuds(20, 23)] })
    await does('add Mine')
    expect(await offered()).toEqual([])
    expect(await told()).toEqual([aboutAt('Mine/Low')])
    await does('add Packs')
    expect(await offered()).toEqual([...thuds(1, 5), ...thuds(20, 23)].sort())
    expect(await told()).toEqual([aboutAt('Packs/Acid')])
  })

  it('leaves on offer another copy of that part, which they allowed, once that part is out of sight', async () => {
    await put({ ...DRUMS, 'Mine/Good': thuds(4, 6), 'Mine/Own': thuds(11, 13), Loose: claps(1, 1) })
    for (const step of ['add Drums', 'reject Drums', ...APART]) await does(step)
    for (const step of ['add Mine', 'allow Mine/Good', 'out Kit/New', 'add Loose']) await does(step)
    expect(await foldersOffered()).toEqual(['Loose', 'Mine/Good', 'Mine/Own'])
    expect(await told()).toEqual([aboutAlone('Drums')])
  })

  it('is kept beside the word on that part, where both were rejected in one sentence', async () => {
    await put(DRUMS)
    await does('add Drums')
    const both = ['Drums', 'Drums/New'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    for (const step of APART) await does(step)
    expect(await offered()).toEqual([])
    expect(await told()).toEqual([aboutAt('Kit/New')])
    await does('add Drums')
    expect(await offered()).toEqual([])
    expect([...(await told())].sort()).toEqual(['Drums', 'Kit/New'].map(aboutAt))
  })

  it('is kept beside the word on that part, also where another folder comes to where that lay for a while', async () => {
    await put({ ...DRUMS, Loose: claps(1, 1) })
    await does('add Drums')
    const both = ['Drums', 'Drums/New'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    const steps = [
      ...['out Drums', 'move Drums/New to Acid/New', 'add Acid', 'out Acid'],
      ...['move Acid/New to Kit/New', 'move Loose to Acid/Loose', 'add Acid', 'add Kit'],
    ]
    for (const step of steps) await does(step)
    expect(await offered()).toEqual([])
    expect(await told()).toEqual([aboutAt('Kit/New')])
    await does('add Drums')
    expect(await offered()).toEqual([])
    expect([...(await told())].sort()).toEqual(['Drums', 'Kit/New'].map(aboutAt))
  })

  it('is not kept once more where that part is rejected in other words', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put(DRUMS)
    for (const step of ['add Drums', 'reject Drums', ...APART]) await does(step)
    const keep = vi.spyOn(records, 'keep')
    await say(host, { reject: [join(base, 'Kit/New')], whole: 'folder', said: 'too soft' })
    expect(keep).toHaveBeenCalledOnce()
  })

  it('is not at the first place when that is named again, where that part was rejected in the same sentence', async () => {
    await put({
      ...{ 'Drums/Old': thuds(1, 2), 'Drums/New': thuds(3, 6) },
      ...{ 'Spare/Old': thuds(1, 2), 'Else/Low': thuds(9, 9) },
    })
    await does('add Drums')
    const both = ['Drums', 'Drums/New'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    const steps = [
      ...[...anew('Drums', 'Kit'), 'out Kit', ...moved('Kit/New', 'Toms/New')],
      ...['move Else to Drums', 'add Drums', 'move Spare/Old to Drums/Old', 'add Drums'],
    ]
    for (const step of steps) await does(step)
    expect(await offered()).toEqual([...thuds(1, 2), ...thuds(9, 9)])
    expect(await told()).toEqual([aboutAt('Toms/New')])
  })
})

describe('a rejection that could not be taken away from where it was kept', () => {
  it.each([
    ['named', ['move Drums to Kit', 'add Kit']],
    ['taken out', ['move Drums to Kit', 'read Kit', 'out Kit', 'read Kit']],
  ])('is told once when the folder is %s, and one word allows it', async (_, steps) => {
    const records = memoryRecords()
    host = { ...host, records }
    await put(DRUMS)
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    vi.spyOn(records, 'drop').mockRejectedValueOnce(new Error('it is locked'))
    const answers: string[] = []
    for (const step of steps) answers.push(await does(step))
    expect(answers.join('\n')).toContain('it is locked')
    expect(await records.all('rejections')).toHaveLength(2)
    expect(await offered()).toEqual(thuds(4, 6))
    expect(await told()).toEqual([aboutAt('Kit/Old')])
    await say(host, { allow: [join(base, 'Kit/Old')] })
    expect(await offered()).toEqual(thuds(1, 6))
    expect(await records.all('rejections')).toEqual([])
  })

  it('is no third one beside two copies that were both rejected', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, 'Copies/Good': thuds(1, 3), 'Copies/Own': thuds(11, 13) })
    for (const step of ['add Drums', 'add Copies']) await does(step)
    const both = ['Drums/Old', 'Copies/Good'].map((path) => join(base, path))
    await say(host, { reject: both, whole: 'folder', said: 'too soft' })
    vi.spyOn(records, 'drop').mockRejectedValueOnce(new Error('it is locked'))
    for (const step of moved('Drums', 'Kit')) await does(step)
    expect(await records.all('rejections')).toHaveLength(3)
    await comesTo([
      [[], ['Copies/Own', 'Kit/New'], 'Copies/Good', 'Kit/Old'],
      [['allow Kit/Old'], ['Copies/Own', 'Kit/New', 'Kit/Old'], 'Copies/Good'],
    ])
    expect(await records.all('rejections')).toHaveLength(1)
  })

  it('says that it lay there until that is taken away, also where this could not be written', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, Kit: thuds(7, 9) })
    for (const step of ['add Drums', 'add Kit', 'reject Drums/Old']) await does(step)
    for (const step of ['move Drums/Old to Kit/Old', 'add Kit']) await does(step)
    const [write, keep] = [records.keep, vi.spyOn(records, 'keep')]
    keep
      .mockImplementationOnce((...its) => write.apply(records, its))
      .mockRejectedValueOnce(new Error('the disk is full'))
    expect(await does('add Drums')).toContain('the disk is full')
    const lay = async (): Promise<unknown> =>
      (await records.all('rejections')).map(({ record }) => record.lay)
    expect(await lay()).toMatchObject([[{ within: join(base, 'Drums'), id: 'Old' }]])
    await comesTo([[['add Drums'], ['Drums/New', 'Kit'], 'Kit/Old']])
    expect(await lay()).toEqual([undefined])
  })

  it('is taken away once something in it is allowed', async () => {
    const records = memoryRecords()
    host = { ...host, records }
    await put(DRUMS)
    for (const step of ['add Drums', 'reject Drums/Old']) await does(step)
    vi.spyOn(records, 'drop').mockRejectedValueOnce(new Error('it is locked'))
    for (const step of moved('Drums', 'Kit')) await does(step)
    expect(await records.all('rejections')).toHaveLength(2)
    await does('allow Kit/Old/Thud 1.wav')
    expect(await records.all('rejections')).toHaveLength(1)
    expect(await offered()).toEqual(['Thud 1', ...thuds(4, 6)])
  })

  it.each(['Kit', 'Attic'])('is taken away from "%s" with the next one named', async (at) => {
    const records = memoryRecords()
    host = { ...host, records }
    await put({ ...DRUMS, Loose: claps(1, 1) })
    await does('add Drums')
    await say(host, { reject: [join(base, 'Drums/Old')], whole: 'folder', said: 'too soft' })
    vi.spyOn(records, 'drop').mockRejectedValueOnce(new Error('it is locked'))
    for (const step of [...moved('Drums', at), 'add Loose']) await does(step)
    expect(await records.all('rejections')).toHaveLength(1)
    expect(await told()).toEqual([aboutAt(`${at}/Old`)])
  })
})

describe('a folder that they turned down but for something in it', () => {
  const PACK: Files = { 'Music/Drums': thuds(1, 3), 'Music/Keys': thuds(4, 6) }
  /** The rest of it is thrown away, and with it the folder that was named. */
  const THROWN = 'move Music to Bin'

  /** A folder of theirs that is just as the good one is, among others or by itself. */
  const MINE: Files = { 'Mine/Drums': thuds(1, 3), 'Mine/Own': thuds(11, 13), Loose: claps(1, 1) }
  interface But extends Omit<Row, 'first' | 'reject' | 'whole'> {
    readonly allow?: string
    readonly but?: string
    /** The folders in which something is offered. */
    readonly on?: readonly string[]
  }

  it.each<But>([
    {
      what: 'the good folder is moved out of it, and the rest is thrown away',
      files: PACK,
      then: ['move Music/Drums to Samples/Drums', THROWN, 'add Samples/Drums'],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'the good folder is thrown away, and a copy of it goes elsewhere with the rest that it lies in',
      files: { ...PACK, 'Music/Loops': thuds(1, 3), 'Music/Keys': thuds(4, 40) },
      then: ['move Music/Drums to Bin/Drums', 'add Music', ...moved('Music', 'Sounds')],
      ...{ left: [], at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the good folder is all that was in it, and more comes into it once it is moved',
      files: { 'Music/Drums': thuds(1, 4), Loose: thuds(20, 21) },
      then: [...moved('Music', 'Sounds'), 'move Loose to Sounds/Loose', 'add Sounds'],
      ...{ left: thuds(1, 4), at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the good folder is all that was in it and gets as many again, and it is moved',
      files: { 'Music/Drums': thuds(1, 4), Loose: thuds(5, 8) },
      then: ['move Loose to Music/Drums/More', ...moved('Music', 'Sounds')],
      ...{ left: thuds(1, 8), at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the same, with more in the good folder than either of them is known by',
      files: { 'Music/Drums': thuds(1, 12), 'Music/Keys': thuds(20, 22) },
      then: ['move Music/Drums to Samples/Drums', THROWN, 'add Samples/Drums'],
      ...{ left: [...thuds(1, 12)].sort(), at: 'Music', but: 'Music/Drums' },
    },
    {
      what: 'all of it is taken out, and the good folder with more than that is put into another one',
      files: { 'Music/Drums': thuds(1, 12), 'Music/Keys': thuds(20, 22), Loose: thuds(30, 31) },
      then: ['out Music', 'move Music/Drums to Loose/Drums', 'add Loose'],
      ...{ left: [...thuds(1, 12), ...thuds(30, 31)].sort(), at: 'Music', but: 'Music/Drums' },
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
      what: 'the good folder is named in its place, and is moved with the rest in a folder in it',
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', 'move Music/Drums to Samples/Drums'],
        ...moved('Music/Keys', 'Samples/Drums/Else/Keys').slice(0, 1),
        'add Samples/Drums',
      ],
      ...{ left: thuds(1, 6), at: 'Music', but: 'Samples/Drums' },
    },
    {
      what: 'the good folder is named in its place, and is taken out and has another name then',
      files: PACK,
      then: ['out Music', 'add Music/Drums', ...anew('Music/Drums', 'Samples/Beats')],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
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
      what: 'the good folder gets the rest in a folder in it, and is not moved',
      files: PACK,
      then: ['move Music/Keys to Music/Drums/Else/Keys', 'add Music'],
      ...{ left: thuds(1, 6), at: 'Music', but: 'Music/Drums' },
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
      what: 'the good folder is taken out and gets another name in it',
      files: { 'Music/Drums': thuds(1, 9), 'Music/Keys': thuds(10, 12) },
      then: [
        ...['out Music', 'add Music/Drums', 'out Music/Drums'],
        ...['move Music/Drums to Music/Beats', 'add Music'],
      ],
      ...{ left: thuds(1, 9), at: 'Music', but: 'Music/Beats' },
    },
    {
      what: 'the folder of a good series is named in its place, and has another name then',
      files: { 'Music/Drums': [...claps(1, 8), ...thuds(1, 3)], 'Music/Keys': thuds(4, 6) },
      allow: 'Music/Drums/Clap #',
      then: ['out Music', 'add Music/Drums', ...anew('Music/Drums', 'Beats')],
      ...{ left: [], at: 'Beats', but: 'Beats/Clap #' },
    },
    {
      what: 'a good series lies right in the first, and one that is in it is moved and named alone',
      files: { Music: [...claps(1, 2), ...thuds(1, 2)], 'Music/Keys': thuds(3, 4) },
      allow: 'Music/Thud #',
      then: [
        ...['out Music', 'add Music/Keys', 'out Music/Keys'],
        ...moved('Music', 'Sounds').slice(0, 1),
        'add Sounds/Keys',
      ],
      ...{ left: [], at: 'Sounds/Keys' },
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
      what: 'the good folder has another name in it',
      files: PACK,
      then: ['move Music/Drums to Music/Beats', 'add Music'],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Beats' },
    },
    {
      what: 'the good folder has another name in it, and all of it is moved',
      files: PACK,
      then: ['out Music', 'move Music/Drums to Music/Beats', ...moved('Music', 'All/Music')],
      ...{ left: thuds(1, 3), at: 'All/Music', but: 'All/Music/Beats' },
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
      ...{ left: thuds(1, 3), at: 'All/Music', but: 'All/Music/Drums' },
    },
    {
      what: 'the good folder is named in its place, there is a copy of it, and the rest is moved',
      files: { ...PACK, 'Copies/Drums': thuds(1, 3) },
      then: [
        ...['add Copies', 'out Music', 'add Music/Drums'],
        ...['move Music/Keys to Sounds/Keys', 'add Sounds'],
      ],
      ...{ left: thuds(1, 3), at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the good folder comes to the first place, and a copy of the rest is put into it there',
      files: {
        ...{ 'Music/Drums': thuds(1, 2), 'Music/Keys': thuds(4, 6) },
        'Spare/Keys': thuds(4, 6),
      },
      then: [
        ...[...anew('Music', 'Sounds'), 'move Sounds/Drums to Music'],
        ...['move Spare/Keys to Music/Keys', 'add Music'],
      ],
      ...{ left: [...thuds(1, 2), ...thuds(4, 6)], at: 'Sounds', but: 'Sounds/Drums' },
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
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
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
      ...{ left: thuds(1, 3), at: 'Samples/Drums/Keys' },
    },
    {
      what: 'the good folder was named by itself, and is poured into another one in the first, which is moved',
      files: {
        ...{ 'Music/Drums/Low': thuds(1, 2), 'Music/Drums/High': thuds(3, 5) },
        'Music/Keys': thuds(6, 8),
      },
      then: [
        'add Music/Drums',
        ...thuds(1, 2).map((each) => `move Music/Drums/Low/${each}.wav to Music/Kit/${each}.wav`),
        ...thuds(3, 5).map((each) => `move Music/Drums/High/${each}.wav to Music/Kit/${each}.wav`),
        ...moved('Music', 'Sounds'),
      ],
      ...{ left: [], at: 'Sounds', but: 'Sounds/Drums' },
    },
    {
      what: 'the good folder is poured into the one around it, and all of it is moved',
      files: {
        ...{ 'Music/Keys/Good': thuds(1, 3), 'Music/Keys/Bad': thuds(4, 6) },
        'Music/Pads': thuds(7, 9),
      },
      allow: 'Music/Keys/Good',
      then: [
        'out Music',
        ...thuds(1, 3).map((each) => `move Music/Keys/Good/${each}.wav to Music/Keys/${each}.wav`),
        ...moved('Music', 'Sounds'),
      ],
      ...{ left: [], at: 'Sounds', but: 'Sounds/Keys/Good' },
    },
    {
      what: 'a good series gets a folder of its own, and comes among the rest then',
      files: { 'Music/Drums': thuds(1, 3), 'Music/Keys': claps(1, 3) },
      allow: 'Music/Drums/Thud #',
      then: [
        ...['out Music', ...moved('Music/Drums', 'Good'), 'out Good'],
        ...thuds(1, 3).map((each) => `move Good/${each}.wav to Music/Keys/${each}.wav`),
        ...moved('Music', 'Pack'),
      ],
      ...{ left: thuds(1, 3), at: 'Pack', but: 'Pack/Keys/Thud #' },
    },
    {
      what: 'a good series is put into the first, and that is moved',
      files: PACK,
      allow: 'Music/Drums/Thud #',
      then: [
        ...[
          'out Music',
          ...thuds(1, 3).map((each) => `move Music/Drums/${each}.wav to Music/${each}.wav`),
        ],
        ...moved('Music', 'Sounds'),
      ],
      ...{ left: thuds(1, 3), at: 'Sounds', but: 'Sounds/Thud #' },
    },
    {
      what: 'a rejected folder called like the good one, with one sound of that, is named alone',
      files: { 'Music/Old/Kicks': thuds(1, 3), 'Music/New/Kicks': ['Thud 1', ...thuds(4, 5)] },
      allow: 'Music/Old/Kicks',
      then: ['out Music', ...moved('Music/New', 'Samples/New')],
      ...{ left: [], at: 'Samples/New' },
    },
    {
      what: 'the good folder was named in its place and is out of sight for a while, and a copy of it is not',
      files: { ...PACK, ...MINE },
      then: [
        ...['out Music', 'add Music/Drums', 'add Mine', 'out Music/Drums', 'add Loose'],
        'add Music',
      ],
      ...{ left: [...thuds(1, 3), ...thuds(11, 13)].sort(), at: 'Music', but: 'Music/Drums' },
      on: ['Loose', 'Mine/Drums', 'Mine/Own', 'Music/Drums'],
    },
    {
      what: 'the same, where the copy is named once the good folder is out of sight',
      files: { ...PACK, ...MINE },
      then: ['out Music', 'add Music/Drums', 'out Music/Drums', 'add Mine', 'add Music'],
      ...{ left: [...thuds(1, 3), ...thuds(11, 13)].sort(), at: 'Music', but: 'Music/Drums' },
      on: ['Mine/Drums', 'Mine/Own', 'Music/Drums'],
    },
    ...[[], ['add Loose']].map((more): But => ({
      what: `the same, where the copy is named by itself, and ${more.length === 0 ? 'nothing' : 'another one'} after that`,
      files: { ...PACK, ...MINE },
      then: [
        ...['out Music', 'add Music/Drums', 'add Mine/Drums', 'out Music/Drums', ...more],
        'add Music',
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
      on: [...(more.length === 0 ? [] : ['Loose']), 'Mine/Drums', 'Music/Drums'],
    })),
    {
      what: 'the good folder is thrown away and put back, and a copy of it lies elsewhere',
      files: { ...PACK, ...MINE },
      then: [
        ...['add Mine/Drums', 'move Music/Drums to Bin/Drums', 'add Music'],
        ...['move Bin/Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
      on: ['Mine/Drums', 'Music/Drums'],
    },
    {
      what: 'the disk of the good folder is away for a while, and a copy of it lies elsewhere',
      files: { ...PACK, ...MINE },
      then: [
        ...['out Music', 'add Music/Drums', 'add Mine/Drums', 'move Music/Drums to Away/Drums'],
        ...['add Loose', 'move Away/Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums' },
      on: ['Loose', 'Mine/Drums', 'Music/Drums'],
    },
    ...[[], ['out Samples/Drums']].map((more): But => ({
      what: `the good folder is named by itself and moved${more.length === 0 ? '' : ', taken out'}, and put back`,
      files: PACK,
      then: [
        ...['out Music', 'add Music/Drums', ...moved('Music/Drums', 'Samples/Drums'), ...more],
        ...['move Samples/Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums', on: ['Music/Drums'] },
    })),
    {
      what: 'the good folder is taken out twice at other places, and put back',
      files: PACK,
      then: [
        ...['out Music', 'move Music/Drums to Kit/Drums', 'add Kit', 'out Kit'],
        ...['move Kit/Drums to Box/Drums', 'add Box', 'out Box'],
        ...['move Box/Drums to Music/Drums', 'add Music'],
      ],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums', on: ['Music/Drums'] },
    },
    {
      what: 'the good folder is put into one of theirs, and that is moved',
      files: { ...PACK, 'Kit/Own': thuds(11, 13), Loose: claps(1, 1) },
      then: [
        ...['add Kit', 'move Music/Drums to Kit/Drums', 'add Kit', 'add Music'],
        ...[...anew('Kit', 'Box'), 'add Loose'],
      ],
      ...{ left: [...thuds(1, 3), ...thuds(11, 13)].sort(), at: 'Music', but: 'Music/Drums' },
      on: ['Box/Drums', 'Box/Own', 'Loose'],
    },
    {
      what: 'the good folder was named by itself, and a part of the first after that',
      files: PACK,
      then: ['out Music', 'add Music/Drums', 'out Music/Drums', 'add Music/Keys', 'add Music'],
      ...{ left: thuds(1, 3), at: 'Music', but: 'Music/Drums', on: ['Music/Drums'] },
    },
  ])('$what', async ({ files, allow = 'Music/Drums', then, left, at, but, on }) => {
    await put(files)
    await does('add Music')
    const [all, good] = ['Music', allow].map((path) => join(base, path))
    await say(host, { reject: [all], whole: 'folder', said: 'like a toy', allow: [good] })
    for (const step of then) await does(step)
    expect(await offered()).toEqual(left)
    if (on) expect(await foldersOffered()).toEqual(on)
    const [told] = (await rejectedList(host)).filter((line) => line.startsWith('- '))
    const said = told.replaceAll(`${base}/`, '')
    expect(said).toContain(`- "${at}" with all that lies in it: "like a toy"`)
    expect(said).toMatch(but ? new RegExp(`, but for (lib:\\w+ )?.*"${but}"\\)?$`) : /, on [\d-]+$/)
  })
})
