// The MIDI files in the folder of what was made: the one beside the sound of a
// piece, and those of recordings that were read, which are of nothing that was
// made. A person's own files lie in the same folder and stay as they are.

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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { soundOf, workOf } from '../../headless/__tests__/works-cases'
import { OutputFolder } from '../output'

vi.setConfig({ testTimeout: 30_000 })

let base: string
let out: string
let works: OutputFolder

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-notes-')))
  out = join(base, 'Made')
  works = new OutputFolder(out, '0.1.0', () => new Date('2026-12-14T12:00:00Z'))
})
afterEach(() => rm(base, { recursive: true }))

const at = (path: string): string => join(out, path)
const bytes = (...its: number[]): Uint8Array => Uint8Array.from(its)
const inFile = async (path: string): Promise<number[]> => [...(await readFile(path))]

describe('the notes of a piece', () => {
  it('lie beside its sound, and are named with it for as long as they are there', async () => {
    const kept = await works.keep(
      workOf('Harbour at six'),
      [soundOf(1)],
      undefined,
      bytes(77, 84, 1),
    )
    const midi = at('harbour-at-six/harbour-at-six@1.mid')
    expect(kept.files).toEqual({
      audio: [at('harbour-at-six/harbour-at-six@1.wav')],
      midi,
      document: at('harbour-at-six/harbour-at-six@1.json'),
    })
    expect(await inFile(midi)).toEqual([77, 84, 1])
    expect(await works.open('harbour-at-six')).toMatchObject({ work: { files: { midi } } })

    const second = await works.keep(workOf('Harbour at six', 2), [soundOf(2)])
    expect(second.files).not.toHaveProperty('midi')
    await rm(midi)
    const found = await works.open('harbour-at-six@1')
    expect('work' in found && found.work.files).not.toHaveProperty('midi')
  })
})

describe('the notes of a recording', () => {
  it('get a file under its name, and the same notes no second one', async () => {
    const path = await works.keepNotes('Strings Loop 04 (100 bpm)', bytes(1, 2))
    expect(path).toBe(at('Notes read/strings-loop-04-100-bpm.mid'))
    expect(await inFile(path)).toEqual([1, 2])
    expect(await works.keepNotes('Strings Loop 04 (100 bpm)', bytes(1, 2))).toBe(path)
    expect(await readdir(at('Notes read'))).toHaveLength(1)
    // A version of something that was made is told from the others.
    expect(await works.keepNotes('harbour-at-six@2-3', bytes(1, 2))).toBe(
      at('Notes read/harbour-at-six@2-3.mid'),
    )
    // The folder is none of what was made.
    expect(await works.all()).toEqual([])
  })

  it('never take the place of a file that is there', async () => {
    await mkdir(at('Notes read'), { recursive: true })
    await writeFile(at('Notes read/loop.mid'), 'a tune of my own')
    await symlink(join(base, 'elsewhere.mid'), at('Notes read/loop 2.mid'))
    const path = await works.keepNotes('loop', bytes(3))
    expect(path).toBe(at('Notes read/loop 3.mid'))
    expect(await works.keepNotes('loop', bytes(4))).toBe(at('Notes read/loop 4.mid'))
    expect(await works.keepNotes('loop', bytes(3))).toBe(path)
    expect(await readFile(at('Notes read/loop.mid'), 'utf8')).toBe('a tune of my own')
    expect(await readdir(base)).toEqual(['Made'])
  })

  it('go nowhere but into that folder', async () => {
    expect(await works.keepNotes('../../up', bytes(1))).toBe(at('Notes read/up.mid'))
    expect(await works.keepNotes('/etc/passwd', bytes(1))).toBe(at('Notes read/etc-passwd.mid'))

    await rm(at('Notes read'), { recursive: true })
    await mkdir(join(base, 'other'))
    await symlink(join(base, 'other'), at('Notes read'))
    await expect(works.keepNotes('loop', bytes(1))).rejects.toThrow(
      `Notes cannot be kept: "${at('Notes read')}" is not a folder. Move it away and ask again.`,
    )
    expect(await readdir(join(base, 'other'))).toEqual([])
  })
})
