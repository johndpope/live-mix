// Where a library is looked through: in every folder of the name that was given, and in no other
// that only a sign tells from it. And what can be played comes before what lies on a disk that
// is not there.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolLibrary } from '../tools/library'
import { callTool } from '../tools/tool'
import { hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

async function ask(
  library: ToolLibrary,
  args: JsonObject,
): Promise<{ text: string; own: string[] }> {
  const answer = await callTool(findSoundsTool, { from: 'library', ...args }, hostOf({ library }))
  const { library: own = [] } = (answer.data ?? {}) as { library?: { name: string }[] }
  return { text: answer.text, own: own.map(({ name }) => name) }
}

describe('a search in a folder', () => {
  it('looks in both that were named under one name', async () => {
    const library = libraryOf({
      '/disk/Samples': [listed('Drums/Kick Alder.wav', { number: 1, seconds: 0.4 })],
      '/home/me/Samples': [listed('Drums/Kick Birch.wav', { number: 2, seconds: 0.4 })],
    })
    const both = await ask(library, { text: 'kick', in: 'Samples' })
    expect([...both.own].sort()).toEqual(['Kick Alder', 'Kick Birch'])
    const one = await ask(library, { text: 'kick', in: '/home/me/Samples/Drums' })
    expect(one.own).toEqual(['Kick Birch'])
  })

  it('looks in no other that a sign tells from it', async () => {
    const library = libraryOf({
      '/sounds': [
        listed('Keys/C/Bell Alder.wav', { number: 1, seconds: 2 }),
        listed('Keys/C#/Bell Birch.wav', { number: 2, seconds: 2 }),
      ],
    })
    for (const [folder, name] of [
      ['C', 'Bell Alder'],
      ['Keys/C#', 'Bell Birch'],
      ['/sounds/Keys/C#', 'Bell Birch'],
    ]) {
      expect((await ask(library, { text: 'bell', in: folder })).own).toEqual([name])
    }
  })

  it('looks nowhere where the name is of signs alone, and says so', async () => {
    const library = libraryOf({ '/sounds': [listed('Kicks/Kick.wav', { number: 1 })] })
    const { text, own } = await ask(library, { text: 'kick', in: '...' })
    expect(own).toEqual([])
    expect(text).toContain('The library has no folder "...".')
  })
})
