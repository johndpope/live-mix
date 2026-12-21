// What a person rejected in a library on a disk, once its folders are renamed,
// moved or taken out of it, a recording comes to an instrument, or the file of
// one is changed. The library finds out by itself what became of its files, and
// what was rejected stays so.

import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  answerOf,
  liftIn,
  type Said,
  say,
  searched,
} from '../../headless/__tests__/rejections-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf } from '../../headless/__tests__/tools-support'
import { inline } from '../../headless/jobs'
import { type ToolHost } from '../../headless/tools/host'
import { labelSound } from '../../headless/tools/label-sound'
import { dying, harmonics, hertz, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

let base: string
let library: DiskLibrary
let host: ToolHost

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-rejected-')))
  library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg: null })
  host = hostOf({ library })
})
afterEach(async () => {
  await library.close()
  await rm(base, { recursive: true })
})

/** Writes sounds of one pitch each, by their paths. */
async function put(sounds: Readonly<Record<string, number>>): Promise<void> {
  for (const [path, pitch] of Object.entries(sounds)) {
    await mkdir(dirname(join(base, path)), { recursive: true })
    // No two of them are as long, so only their names can make an instrument of them.
    const seconds = pitch / 60
    const struck = shaped(tone(seconds, hertz(pitch), harmonics(1, 4)), dying(0.3))
    await writeFile(join(base, path), wavOf(struck))
  }
}

/** What is offered of the library, by what it is called and where it lies. */
async function offered(text: string): Promise<readonly string[]> {
  const { own } = await searched(host, { text, from: 'library', limit: 40 })
  const all = own.flatMap((id) => library.get(id)?.places.filter(({ away }) => !away) ?? [])
  return all.map(({ path }) => path).sort()
}

const PIANOS = {
  'Sounds/Keys/Piano dull.wav': 60,
  'Sounds/Keys/Piano tinny.wav': 64,
  'Sounds/Upright/Piano warm.wav': 62,
}

describe('a library on a disk', () => {
  it('has a folder rejected by the name that it was given since', async () => {
    await put(PIANOS)
    await library.add(join(base, 'Sounds'))
    await rename(join(base, 'Sounds/Keys'), join(base, 'Sounds/Old Piano'))
    await library.add(join(base, 'Sounds'))

    const said = await say(host, { reject: ['Old Piano'], whole: 'folder', said: 'like a toy' })
    expect(said).toContain('That leaves out 2 sounds now')
    expect(await offered('piano')).toEqual(['Upright/Piano warm.wav'])
  })

  it('keeps what was rejected in it when all of it is moved', async () => {
    await put(PIANOS)
    await library.add(join(base, 'Sounds'))
    await say(host, { reject: ['Keys'], whole: 'folder', said: 'like a toy' })
    await rename(join(base, 'Sounds'), join(base, 'Samples'))
    // It is known again by what is in it, and nothing of that is read anew.
    expect(await library.add(join(base, 'Samples'))).toMatchObject({ known: 3, read: 0 })

    expect(await offered('piano')).toEqual(['Upright/Piano warm.wav'])
    const { text } = await searched(host, { text: 'piano', from: 'library' })
    expect(liftIn(text)).toEqual({ allow: [join(base, 'Samples/Keys')] })
  })

  it('knows what a person said can be used once it is opened anew, and no model takes that away', async () => {
    const notes = { C3: 48, E3: 52, G3: 55 }
    await put(
      Object.fromEntries(
        Object.entries(notes).map(([note, pitch]) => [`Sounds/Keys/Piano ${note}.wav`, pitch]),
      ),
    )
    await library.add(join(base, 'Sounds'))
    await say(host, { reject: ['Piano C3'], said: 'it squeaks' })
    await say(host, { allow: ['Piano C3'] })
    await library.close()
    library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg: null })
    host = hostOf({ library })
    const { own } = await searched(host, { text: 'piano', from: 'library', kind: 'instrument' })
    await answerOf(labelSound, { sound: own[0], rejected: 'it is thin' }, host)
    expect(await offered('piano')).toEqual(['Keys/Piano C3.wav'])
  })

  it('has nothing rejected in a folder that was named after another was taken out', async () => {
    await put({
      'One/Kicks/Kick 1.wav': 40,
      'Two/Kicks/Kick 1.wav': 43,
      'Two/Kicks/Kick 2.wav': 45,
    })
    await library.add(join(base, 'One'))
    await say(host, { reject: [join(base, 'One/Kicks')], whole: 'folder', said: 'too soft' })
    const [one] = library.folders()
    await library.forget(join(base, 'One'))
    await library.add(join(base, 'Two'))
    // It has an id of its own.
    expect(library.folders()).toMatchObject([{ path: join(base, 'Two') }])
    expect(library.folders()[0].id).not.toBe(one.id)
    expect(await offered('kick')).toEqual(['Kicks/Kick 1.wav', 'Kicks/Kick 2.wav'])

    await library.add(join(base, 'One'))
    expect(await offered('kick')).toEqual(['Kicks/Kick 1.wav', 'Kicks/Kick 2.wav'])
  })

  const DRUMS = {
    'Samples/Drums/Old/Kick 1.wav': 40,
    'Samples/Drums/Old/Kick 2.wav': 43,
    'Samples/Drums/New/Kick 3.wav': 45,
    'Samples/Loose/Kick 4.wav': 47,
  }
  it.each<{ first: string; then: string; reject: string; whole: Said['whole']; left: string[] }>([
    {
      ...{ first: 'Samples/Drums', then: 'Samples', reject: 'Samples/Drums/Old', whole: 'folder' },
      left: ['Drums/New/Kick 3.wav', 'Loose/Kick 4.wav'],
    },
    {
      ...{ first: 'Samples', then: 'Samples/Drums', reject: 'Samples/Drums/Old', whole: 'folder' },
      left: ['New/Kick 3.wav'],
    },
    {
      ...{ first: 'Samples/Drums', then: 'Samples', reject: 'Kick 1', whole: 'series' },
      left: ['Drums/New/Kick 3.wav', 'Loose/Kick 4.wav'],
    },
    {
      ...{ first: 'Samples', then: 'Samples/Drums', reject: 'Kick 1', whole: 'series' },
      left: ['New/Kick 3.wav'],
    },
    {
      ...{ first: 'Samples/Drums', then: 'Samples', reject: 'Samples/Drums', whole: 'folder' },
      left: ['Loose/Kick 4.wav'],
    },
    {
      ...{ first: 'Samples', then: 'Samples/Drums', reject: 'Samples', whole: 'folder' },
      left: [],
    },
  ])(
    'keeps the $whole of $reject rejected where $then is named in the place of $first',
    async ({ first, then, reject, whole, left }) => {
      await put(DRUMS)
      await library.add(join(base, first))
      const asked = whole === 'folder' ? join(base, reject) : reject
      await say(host, { reject: [asked], whole, said: 'too soft' })
      await library.forget(join(base, first))
      await library.add(join(base, then))
      expect(await offered('kick')).toEqual(left)
      // It is told where it lies, and offered again by that.
      const { text } = await searched(host, { text: 'kick', from: 'library' })
      const lies = whole === 'folder' ? asked : `${join(base, 'Samples/Drums/Old')}/Kick #`
      expect(liftIn(text)).toEqual({ allow: [lies] })
      await say(host, liftIn(text))
      expect(await offered('kick')).toHaveLength(then === 'Samples' ? 4 : 3)
    },
  )

  it.each<{ reject: string; whole: Said['whole']; left: string[] }>([
    {
      ...{ reject: 'One/Drums/Old', whole: 'folder' },
      left: ['Drums/New/Kick 3.wav', 'Loose/Kick 4.wav'],
    },
    { reject: 'Kick 1', whole: 'series', left: ['Drums/New/Kick 3.wav', 'Loose/Kick 4.wav'] },
    { reject: 'One', whole: 'folder', left: [] },
  ])(
    'keeps the $whole of $reject rejected in a folder that was taken out, moved and named again',
    async ({ reject, whole, left }) => {
      const at = (top: string): Record<string, number> =>
        Object.fromEntries(Object.entries(DRUMS).map(([p, n]) => [p.replace('Samples', top), n]))
      await put(at('One'))
      await library.add(join(base, 'One'))
      const asked = whole === 'folder' ? join(base, reject) : reject
      await say(host, { reject: [asked], whole, said: 'too soft' })
      await library.forget(join(base, 'One'))
      // Another one is named first, so that no number can be the same by chance.
      await put({ 'Two/Drums/Old/Snare.wav': 52 })
      await library.add(join(base, 'Two'))
      await mkdir(join(base, 'Moved'))
      await rename(join(base, 'One'), join(base, 'Moved/One'))
      await library.add(join(base, 'Moved/One'))
      expect(await offered('kick')).toEqual(left)
      expect(await offered('snare')).toEqual(['Drums/Old/Snare.wav'])
    },
  )

  it.each(['Drums/Old', ''])(
    'keeps what was rejected at "%s" rejected in a larger folder that has it, once it was taken out',
    async (way) => {
      const kicks = { 'Drums/Old/Kick 1.wav': 40, 'Drums/Old/Kick 2.wav': 43 }
      const at = (top: string): Record<string, number> =>
        Object.fromEntries(Object.entries(kicks).map(([path, pitch]) => [`${top}/${path}`, pitch]))
      // Another sound lies where the copy would, had it not one folder more over it.
      const others = { 'Backup/Loose/Kick 3.wav': 45, 'Backup/Drums/Old/Kick 4.wav': 47 }
      await put({ ...at('One'), ...at('Backup/One'), ...others })
      await library.add(join(base, 'One'))
      await say(host, { reject: [join(base, 'One', way)], whole: 'folder', said: 'too soft' })
      await library.forget(join(base, 'One'))
      await library.add(join(base, 'Backup'))
      // A copy looks as the folder itself would that was moved there. Nothing else in it goes with that.
      expect(await offered('kick')).toEqual(['Drums/Old/Kick 4.wav', 'Loose/Kick 3.wav'])
    },
  )

  it('has an instrument rejected still once one more recording came to it', async () => {
    const notes = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67 }
    const pathOf = (note: string): string => `Sounds/Toy Piano/Toy Piano ${note}.wav`
    await put(Object.fromEntries(Object.entries(notes).map(([note, at]) => [pathOf(note), at])))
    await library.add(join(base, 'Sounds'))
    const search = { text: 'toy piano', kind: 'instrument', from: 'library' }
    const [was] = (await searched(host, search)).own
    await say(host, { reject: [was], said: 'like a toy' })

    await put({ [pathOf('A4')]: 69 })
    await library.add(join(base, 'Sounds'))
    const { hits } = await library.search({ text: 'toy piano', type: 'instrument', limit: 5 })
    expect(hits).toHaveLength(1)
    expect(hits[0].entry.id).not.toBe(was)
    expect(await offered('toy piano')).toEqual([])
    const { text } = await searched(host, search)
    expect(text).toContain(`${hits[0].entry.id} "Toy Piano" ("like a toy")`)
  })

  it.each<readonly [way: string, said: (kit: string) => Promise<unknown>]>([
    ['by a verdict', (kit) => say(host, { reject: [kit], said: 'like a toy' })],
    [
      'by a label',
      (sound) => answerOf(labelSound, { sound, rejected: 'like a toy', person: true }, host),
    ],
  ])('has one with a file of its own rejected still once that is changed: %s', async (_, no) => {
    await put({ 'Sounds/Kit/Kick 1.wav': 40, 'Sounds/Kit/Kick 2.wav': 43, 'Sounds/Kick 3.wav': 47 })
    const search = { kind: 'instrument', from: 'library' }
    /** Its file as an update of the pack leaves it, and the id that the kit has by it. */
    async function withLevel(volume: number): Promise<string> {
      const regions = [1, 2].map(
        (n) => `<region> sample=Kick ${n}.wav key=${35 + n} volume=${volume}`,
      )
      await writeFile(join(base, 'Sounds/Kit/Dusty.sfz'), regions.join('\n'))
      await library.add(join(base, 'Sounds'))
      return (await library.search({ type: 'instrument', limit: 5 })).hits[0].entry.id
    }
    const was = await withLevel(0)
    await no(was)
    expect(await offered('kick')).toEqual(['Kick 3.wav'])

    const is = await withLevel(-3)
    expect(is).not.toBe(was)
    expect(await offered('kick')).toEqual(['Kick 3.wav'])
    const { own, text } = await searched(host, search)
    expect(own).toEqual([])
    expect(text).toContain(`${is} "Dusty" ("like a toy")`)
  })
})
