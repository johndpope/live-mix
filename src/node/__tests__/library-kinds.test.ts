// What a file is by how its name ends: a sound, an instrument, or a file of
// another program. Whoever has a thousand of the last wants to know what they
// are, and what can be done about them.

import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { inline } from '../../headless/jobs'
import { big } from '../../library/__tests__/fixtures/byte-writer'
import { exsFile } from '../../library/__tests__/fixtures/exs-writer'
import { liveFile, other, rack } from '../../library/__tests__/fixtures/rack-writer'
import { INSTRUMENT_FILES } from '../../library/instrument-host'
import { DiskLibrary } from '../library/disk-library'
import { instrumentKind, kindOf } from '../library/kinds'

describe('a file by its name', () => {
  it('is an instrument of each kind that has a reader, in any case', () => {
    for (const kind of Object.keys(INSTRUMENT_FILES)) {
      expect(instrumentKind(`Some Folder/Made.up.${kind.toUpperCase()}`)).toBe(kind)
      expect(kindOf(`keys.${kind}`)).toBe('instrument')
    }
    // Each object has these, and no file is an instrument for that.
    for (const name of ['a.constructor', 'b.toString', 'c.__proto__', 'sfz', 'x.sfz/y', '.sfz']) {
      expect(instrumentKind(name), name).toBeUndefined()
    }
  })

  it.each([
    ['sound', 'a.wav b.WAVE c.bwf d.aif e.AIFF f.aifc g.flac h.caf'],
    ['packed', 'a.mp3 b.aac c.ogg d.oga e.opus f.M4A'],
    ['kontakt', 'a.nki b.nkm c.nkc d.nkr e.nkx f.NCW g.nicnt h.nksn i.nkb j.nkp k.nks'],
    ['rex', 'a.rx2 b.REX c.rcy'],
    ['pack', 'a.alp'],
    ['soundfont', 'a.sf2 b.sf3'],
    ['silent', 'a.wav.asd b.ASD'],
    ['other', 'a.txt b.mid c wav d.wavs folder.wav/e mp3 f.'],
  ])('is %s', (kind, names) => {
    for (const name of names.split(' ')) expect(kindOf(name), name).toBe(kind)
  })
})

describe('a scan of a folder with files of other programs in it', () => {
  let base: string
  let samples: string
  let library: DiskLibrary

  beforeEach(async () => {
    base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-kinds-')))
    samples = join(base, 'Samples')
    library = await DiskLibrary.open({ home: join(base, 'home'), workers: inline, ffmpeg: null })
  })
  afterEach(async () => {
    await library.close()
    await rm(base, { recursive: true })
  })

  async function put(path: string, content: Uint8Array | string = 'made up'): Promise<void> {
    await mkdir(dirname(join(samples, path)), { recursive: true })
    await writeFile(join(samples, path), content)
  }

  it('says of each kind what it is and what to do, in a line of its own', async () => {
    for (const name of ['Grand.nki', 'Grand_001.nkx', 'Grand/a.ncw', 'b.nkc']) await put(name)
    for (const name of ['Break.rx2', 'Choir.sf2', 'Wide Pack.alp', 'Read me.txt']) await put(name)
    // Live keeps one of these beside each sample that it has shown, and nobody misses them.
    await put('Kick.wav.asd')
    const common = big().u16(1).u32(100).u16(16)
    common.raw([0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0]).text('able').raw([0, 0])
    const chunks = big().text('AIFC').chunk('COMM', common.done()).chunk('SSND', new Uint8Array(90))
    await put('Keys.aif', big().chunk('FORM', chunks.done()).done())

    const { passed, read } = await library.add(samples)
    expect(read).toBe(0)
    expect(passed.map(({ why, count }) => [why, count])).toEqual([
      ['pack', 1],
      ['live', 1],
      ['kontakt', 4],
      ['rex', 1],
      ['soundfont', 1],
      ['other', 1],
    ])
    const said = Object.fromEntries(passed.map((each) => [each.why, each.said]))
    expect(said.pack).toContain('Open each of them in Live, which installs it')
    expect(said.live).toContain('Only Live opens these samples')
    expect(said.kontakt).toContain('WAV, AIFF, FLAC or CAF')
    expect(said.rex).toContain('REX loops')
    expect(said.soundfont).toContain('not read here yet')
    for (const each of passed) expect(each.said).toMatch(/^[A-Z][^—→]*\.$/)
    expect(JSON.stringify(passed)).not.toContain('.asd')
    // It is known the next time, and still said.
    expect((await library.add(samples)).passed).toEqual(passed)
  })

  it('counts the presets that have no recordings in them, in one line', async () => {
    const preset = (inside: string) => gzipSync(liveFile(inside))
    await put(
      'Slow Waves.adg',
      preset(rack({ chains: [{ devices: [other('InstrumentVector')] }] })),
    )
    await put('Bright Bell.adv', preset(other('Operator')))
    await put('Wide.adg', preset(rack({ kind: 'AudioEffectGroupDevice', chains: [] })))
    await put('Empty.exs', exsFile({}))
    const { passed, instruments } = await library.add(samples)
    expect(instruments).toBe(0)
    expect(passed).toMatchObject([{ why: 'preset', count: 4 }])
    expect(passed[0].said).toMatch(/^[A-Z].*recordings.*\.$/)
    // What each of them is stands beside its name.
    expect(passed[0].examples).toHaveLength(3)
    for (const { said } of passed[0].examples) expect(said).toMatch(/^(a|an) /)
    expect((await library.add(samples)).passed).toEqual(passed)
  })

  it('says why the file of an instrument cannot be unpacked', async () => {
    await put('Rack.adg', gzipSync('<Made/>'.repeat(200)).subarray(0, -10))
    const { passed } = await library.add(samples)
    expect(passed).toMatchObject([
      {
        why: 'unreadable',
        examples: [{ path: 'Rack.adg', said: expect.stringContaining('cut off or damaged') }],
      },
    ])
    expect((await library.add(samples)).passed).toEqual(passed)
  })
})
