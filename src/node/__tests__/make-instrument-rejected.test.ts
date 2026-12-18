// What a person says no to, beside the instruments that are made of their
// recordings: one that is turned down takes nothing else with it, it can be
// named by its version, and whoever makes one is offered nothing that was
// turned down, and is told where they name it all the same.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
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

describe('an instrument that is made of what was turned down', () => {
  const THESE = 'They asked never to hear these again, and they are played all the same:'
  /** The lines that an answer begins with, before the empty one that ends them. */
  const firstOf = async (sent: JsonObject): Promise<readonly string[]> =>
    (await attic.said(sent)).split('\n\n')[0].split('\n')

  it('says so before all else, also where it is only checked, and wherever it is told of', async () => {
    const sent = { name: 'thin kit', drums: { kick: 'BD 04', snare: ['SD 2', 'SD 1'] } }
    expect((await firstOf({ ...sent, check: true }))[0]).toMatch(/^"thin kit" would be /)
    await say(attic.host, { reject: ['SD 1'], said: 'too thin' })
    const told = [
      'They asked never to hear this again, and it is played all the same:',
      '- drums.snare: lib:… "SD 1" was rejected ("too thin")',
      'Take another in its place. Only if they say that it may come back does keep_verdict {"allow":["lib:…"]} offer it again.',
    ]
    expect(await firstOf({ ...sent, check: true })).toEqual(told)
    expect(await attic.said({ ...sent, check: true })).toContain('\n\n"thin kit" would be ')
    expect(await firstOf(sent)).toEqual(told)
    expect(await attic.said({ from: 'thin kit' })).toContain('\n\n"thin kit" is a kit ')
    expect(await firstOf({ from: 'thin kit' })).toEqual(told)
    await say(attic.host, { allow: ['SD 1'] })
    expect((await firstOf({ from: 'thin kit' }))[0]).toMatch(/^"thin kit" is a kit /)
  })

  it('names three of them with where each lies on it, and counts the others', async () => {
    await say(attic.host, { reject: ['low e'], whole: 'folder', said: 'out of tune' })
    const softly = [
      { sound: 'a soft', strength: [1, 80] },
      { sound: 'a hard', strength: [81, 127] },
    ]
    const notes = { E2: 'low e', A2: softly, D3: 'open d', E3: 'open d' }
    const out = 'was rejected with the folder "Guitar" ("out of tune")'
    expect(await firstOf({ name: 'evening guitar', notes, check: true })).toEqual([
      THESE,
      `- notes.E2: lib:… "low e" ${out}`,
      `- notes.A2: lib:… "a soft" ${out}`,
      `- notes.A2: lib:… "a hard" ${out}`,
      '- and 1 more',
      'Take others in their place. Only if they say that these may come back does keep_verdict {"allow":["lib:…","lib:…","lib:…"]} offer those named here again.',
    ])
    // With three there is nothing to count.
    const three = { name: 'evening guitar', notes: { E2: 'low e', A2: softly }, check: true }
    const all = await firstOf(three)
    expect(all).toHaveLength(5)
    expect(all.at(-1)).toMatch(/ offer them again\.$/)
  })

  it('is told by who turned each of them down', async () => {
    await say(attic.host, { reject: ['SD 1'], said: 'too thin' })
    await callTool(labelSound, { sound: 'BD 04', rejected: 'it clicks' }, attic.host)
    const drums = { kick: 'BD 04', snare: 'SD 1' }
    const lines = await firstOf({ name: 'thin kit', drums, check: true })
    expect(lines).toHaveLength(6)
    expect(lines[1]).toBe('- drums.snare: lib:… "SD 1" was rejected ("too thin")')
    expect(lines.slice(3)).toEqual([
      'A model turned this down, and not the person, and it is played all the same:',
      '- drums.kick: lib:… "BD 04" was rejected (a model said "it clicks")',
      'Take another in its place. Where that is not so any more, label_sound {"sound":"lib:…","rejected":null} takes it back.',
    ])
  })

  it('is told after what of that cannot be read', async () => {
    const lost = /^1 rejection does not count here, so what was turned down may come up again: /
    const sent = { name: 'thin kit', drums: { kick: 'BD 04' }, check: true }
    await attic.host.records?.keep('rejections', 'by hand', { what: 'maker' })
    expect(await firstOf(sent)).toEqual([expect.stringMatching(lost)])
    await say(attic.host, { reject: ['BD 04'], said: 'too thin' })
    expect((await firstOf(sent)).slice(0, 2)).toEqual([
      expect.stringMatching(lost),
      'They asked never to hear this again, and it is played all the same:',
    ])
  })

  it('says it of the one that it is made from', async () => {
    await say(attic.host, { reject: ['attic machine'], said: 'too thin' })
    const change = { drums: { snare: { level: -4 } } }
    const lines = await firstOf({ from: 'attic machine', change, check: true })
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe('- from: lib:… "attic machine" was rejected ("too thin")')
  })

  it('is out with them, and comes back alone', async () => {
    await say(attic.host, { reject: ['CH 1', 'OH 1'], said: 'too bright' })
    expect(await offered('hat box')).not.toContain('hat box')
    // What it is made from is told of once, by what that plays.
    const lines = await firstOf({ from: 'hat box' })
    expect(lines.slice(0, 3)).toEqual([
      THESE,
      '- drums.closed hat: lib:… "CH 1" was rejected ("too bright")',
      '- drums.open hat: lib:… "OH 1" was rejected ("too bright")',
    ])
    expect(lines).toHaveLength(4)
    await say(attic.host, { allow: ['hat box'] })
    expect(await offered('hat box')).toContain('hat box')
    expect(await offered('hat')).not.toEqual(expect.arrayContaining(['CH 1']))
    expect(await firstOf({ from: 'hat box' })).toEqual(lines)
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
