// What a person says no to, beside the instruments that are made of their
// recordings: one that is turned down takes nothing else with it, it can be
// named by its version, and whoever makes one is offered nothing that was
// turned down.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { say, wrongIn } from '../../headless/__tests__/rejections-support'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { soundFinder } from '../../headless/tools/finder'
import { labelSound } from '../../headless/tools/label-sound'
import { rejectedIn } from '../../headless/tools/rejected'
import { callTool } from '../../headless/tools/tool'
import { type LibraryEntry } from '../../library/types'
import { type Attic, atticOf, plainly, RECORDINGS } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })

let attic: Attic

beforeEach(async () => {
  attic = await atticOf(RECORDINGS)
  await attic.call({ name: 'attic machine', drums: { kick: 'BD 04', snare: ['SD 1', 'SD 2'] } })
  await attic.call({ from: 'attic machine', change: { drums: { snare: { level: -2 } } } })
  await attic.call({ name: 'hat box', drums: { 'closed hat': 'CH 1', 'open hat': 'OH 1' } })
})
afterEach(() => attic.close())

/** What a search of the library offers for some words. */
async function offered(text: string): Promise<string[]> {
  const { data } = await callTool(findSoundsTool, { text, from: 'library', limit: 20 }, attic.host)
  const { library } = data as unknown as { library: { id: string }[] }
  return library.flatMap(({ id }) => attic.library.get(id)?.name ?? [])
}

/** The version of an instrument that was made here. */
function version(asked: string): LibraryEntry {
  const its = attic.library.instruments.named(asked)
  if (!its || !('entry' in its)) throw new Error(JSON.stringify(its))
  return its.entry
}

describe('an instrument that was made here and is turned down', () => {
  it('is offered no more, and takes neither its recordings nor what else was made here with it', async () => {
    const said = await say(attic.host, { reject: ['attic machine'], said: 'too thin' })
    expect(plainly(said, attic.base)).toContain('lib:… "attic machine"')
    expect(said).not.toMatch(/recording/)
    expect(await offered('attic machine')).not.toContain('attic machine')
    expect(await offered('snare')).toEqual(expect.arrayContaining(['SD 1', 'SD 2']))
    expect(await offered('hat box')).toContain('hat box')
    // It lies in one folder with all that are made here, and that says nothing of them.
    const rejected = await rejectedIn(attic.host)
    expect(rejected.beside(version('hat box'))).toEqual({ folder: 0, series: 0 })
    // Whoever names it gets it all the same.
    expect(await soundFinder(attic.host).find('attic machine')).toMatchObject({
      sound: { name: 'attic machine' },
    })
  })

  it('is one version of it, where that is what was named', async () => {
    await say(attic.host, { reject: ['attic machine@1'], said: 'the snare is too loud' })
    const rejected = await rejectedIn(attic.host)
    expect(rejected.by(version('attic machine@1'))).toMatchObject({ what: 'instrument' })
    expect(rejected.by(version('attic machine@2'))).toBeUndefined()
    expect(await offered('attic machine')).toContain('attic machine')
    expect(await wrongIn(attic.host, { reject: ['attic machine@9'], said: 'no' })).toEqual([
      expect.stringContaining(
        'there is no version 9 of "attic machine": the newest is attic machine@2.',
      ),
    ])
  })

  it('goes by itself: it lies in no folder that could be turned down with it', async () => {
    for (const whole of ['folder', 'series'] as const) {
      const wrong = await wrongIn(attic.host, { reject: ['attic machine'], whole, said: 'no' })
      expect(plainly(wrong.join('\n'), attic.base)).toContain(
        'lib:… "attic machine" was made here and lies in no folder. Leave "whole" out to reject it alone.',
      )
    }
    const wrong = await wrongIn(attic.host, { reject: ['own'], whole: 'folder', said: 'no' })
    expect(wrong.join('\n')).not.toContain('own/')
    expect((await rejectedIn(attic.host)).isAny).toBe(false)
  })
})

describe('a recording that was turned down', () => {
  it('is what an instrument is made of where it is named, and is offered to nobody who names none', async () => {
    const near = async (): Promise<string> =>
      attic.said({ name: 'thin kit', drums: { kick: 'SD 3' }, check: true })
    expect(await near()).toContain('("SD 1")')
    await say(attic.host, { reject: ['SD 1'], said: 'too thin' })
    expect(await near()).toContain('("SD 2")')
    expect(await near()).not.toContain('("SD 1")')
    expect(await attic.said({ name: 'thin kit', drums: { snare: 'SD 1' }, check: true })).toContain(
      '- snare: "SD 1"',
    )
  })
})

describe('a version that there is none of', () => {
  it('is told of where somebody says what it is', async () => {
    const sent = { sound: 'attic machine@9', tags: ['dusty'] }
    const { text, failed } = await callTool(labelSound, sent, attic.host)
    expect(failed).toBe(true)
    expect(text).toBe('There is no version 9 of "attic machine": the newest is attic machine@2.')
  })
})
