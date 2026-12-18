// An instrument that was made here, for whoever uses it: a piece finds it by
// its name and by any of its versions, a search has it in a line, and what is
// told of it later is what was answered when it was made.

import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { inline, type Workers } from '../../headless/jobs'
import { checkPiece } from '../../headless/piece'
import { prepare } from '../../headless/piece/prepare'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { soundFinder } from '../../headless/tools/finder'
import { labelSound } from '../../headless/tools/label-sound'
import { makeSound } from '../../headless/tools/make-sound'
import { callTool } from '../../headless/tools/tool'
import { RATE } from '../../library/__tests__/fixtures/made-audio'
import { type DiskLibrary } from '../library/disk-library'
import { type Attic, atticOf, plainly, RECORDINGS } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })

const KIT = { kick: 'BD 04', snare: ['SD 1', 'SD 2'], 'closed hat': 'CH 1', 'open hat': 'OH 1' }

let attic: Attic

/** The ids of the three versions, the oldest first. */
let ids: string[]

beforeAll(async () => {
  attic = await atticOf(RECORDINGS)
  await attic.call({ name: 'attic machine', drums: KIT })
  await attic.call({ from: 'attic machine', change: { drums: { 'open hat': { level: -2 } } } })
  await attic.call({ from: 'attic machine', change: { drums: { clap: 'CP' } } })
  await attic.call({ name: 'evening guitar', notes: { E2: 'low e', A2: ['a soft', 'a hard'] } })
  ids = [1, 2, 3].map((version) => {
    const its = attic.library.instruments.named(`attic machine@${version}`)
    if (!its || !('entry' in its)) throw new Error(JSON.stringify(its))
    return its.entry.id
  })
})
afterAll(() => attic.close())

const found = (asked: string) => soundFinder(attic.host).find(asked)

async function described(...sounds: string[]): Promise<string> {
  const { text } = await callTool(describeSoundsTool, { sounds }, attic.host)
  return plainly(text, attic.base)
}

describe('an instrument that was made here', () => {
  it('is what a part plays by its name, and it is said which version that is', async () => {
    expect(await found('attic machine')).toMatchObject({
      sound: { id: ids[2], name: 'attic machine', role: 'drums' },
      said: '"attic machine" is attic machine@3',
    })
    // There is only one of these. Its lowest key is heard an octave down, and its highest one up.
    const guitar = await found('Evening Guitar')
    expect(guitar).toMatchObject({ sound: { name: 'evening guitar', range: [40 - 12, 45 + 12] } })
    expect(guitar).not.toHaveProperty('said')
  })

  it('is played by each of its versions, and by the id of each', async () => {
    for (const [i, id] of ids.entries()) {
      const byName = await found(`attic machine@${i + 1}`)
      expect(byName).toMatchObject({ sound: { id } })
      expect(byName).not.toHaveProperty('said')
      expect(await found(id)).toMatchObject({ sound: { id } })
    }
    const drums = async (asked: string): Promise<string[]> => {
      const its = await found(asked)
      return 'sound' in its ? Object.keys(its.sound.drums ?? {}) : []
    }
    expect(await drums('attic machine@1')).toEqual(['kick', 'snare', 'closed hat', 'open hat'])
    expect(await drums('attic machine')).toContain('clap')
  })

  it('has its strings mended by the workers of the host, however it is asked for', async () => {
    const { data } = await attic.call({ from: 'evening guitar' })
    const id = data?.id as string
    for (const sound of ['evening guitar', 'evening guitar@1', id, 'the evening guitar']) {
      const jobs: string[] = []
      const workers: Workers = {
        width: 1,
        run: (name, input, how) => {
          jobs.push(name)
          return inline.run(name, input, how)
        },
      }
      // What was mended once is kept for a library, and this is another one each time.
      const library = Object.create(attic.library) as DiskLibrary
      const { piece } = await checkPiece(
        {
          ...{ title: 'One key', tempo: 60, parts: { keys: { sound } } },
          sections: { A: { bars: 1, play: { keys: 'A2:4' } } },
        },
        { finder: soundFinder({ ...attic.host, library, workers }) },
      )
      if (!piece) throw new Error(`there is no ${sound}`)
      expect(piece.parts.map((part) => part.sound.id)).toEqual([id])
      for (const { work } of prepare(piece, RATE).parts) for (const { job } of work) await job()
      expect(jobs, sound).toEqual(['flaws', 'ring'])
    }
  })

  it('is told of where a version is asked for that there is none of', async () => {
    const said = 'there is no version 9 of "attic machine": the newest is attic machine@3'
    expect(await found('attic machine@9')).toEqual({ wrong: said, near: ['attic machine@3'] })
    expect(await described('attic machine@9')).toBe(`${said.replace('there', 'There')}.`)
  })

  it('is told of where one drum of it is asked for, which is a row of its steps', async () => {
    const said =
      '"attic machine" is a kit, and one drum of it is a row of its steps: "sound": "attic machine" with {"steps": {"closed hat": "x..x"}}'
    expect(await found('attic machine/closed hat')).toEqual({ wrong: said })
    expect(await found('Attic Machine@1/hats')).toEqual({
      wrong: said.replace(/"attic machine"/g, '"Attic Machine@1"'),
    })
    // It has no such drum, and what it has is told.
    expect(await found('attic machine/cowbell')).toEqual({
      wrong:
        '"attic machine" is a kit, and has no "cowbell". It has kick, snare, clap, closed hat and open hat, and one of them is a row of its steps: "sound": "attic machine" with {"steps": {"kick": "x..x"}}',
    })
    // What has notes is not asked for by one of them.
    expect(await found('evening guitar/E2')).not.toMatchObject({
      wrong: expect.stringContaining('is a kit') as string,
    })
  })

  it('is told by describe_sounds in the words it was answered with', async () => {
    for (const [asked, from] of [
      ['attic machine', 'attic machine'],
      [ids[2], 'attic machine'],
      ['attic machine@1', 'attic machine@1'],
      ['evening guitar', 'evening guitar'],
    ]) {
      const lines = (await attic.said({ from })).split('\n')
      expect((await described(asked)).split('\n')).toEqual(expect.arrayContaining(lines))
    }
    const text = await described('attic machine@1')
    expect(text).toContain('made here (attic machine@1, lib:…), and the newest is attic machine@3.')
    expect(text).toContain('- snare: "SD 1" and "SD 2" in turn')
    expect(text).toContain('- its file: "~/home/instruments/attic machine@1.sfz"')
  })

  it('is told with what of it is away now, however it is asked for, and not once that is back', async () => {
    const [file, elsewhere] = ['sounds/Machine/SD 1.wav', 'SD 1.wav'].map((path) =>
      join(attic.base, path),
    )
    const told = async (): Promise<string[]> => [
      await attic.said({ from: 'attic machine' }),
      await described('attic machine'),
    ]
    const whole = await told()
    await rename(file, elsewhere)
    try {
      const away =
        /\n- it cannot be played now: The instrument "attic machine" lacks a recording\. "SD 1" cannot be played: its file was at "~\/sounds\/Machine\/SD 1\.wav" and is not there any more\. Look through the folder "~\/sounds" again\.$/
      for (const [i, text] of (await told()).entries()) {
        expect(text).toMatch(away)
        expect(text.replace(away, '')).toBe(whole[i])
      }
    } finally {
      await rename(elsewhere, file)
    }
    expect(await told()).toEqual(whole)
  })

  it('is found by what it is, in a line that says it was made here', async () => {
    const { text } = await callTool(
      findSoundsTool,
      { text: 'attic machine', from: 'library', limit: 3 },
      attic.host,
    )
    const line = plainly(text, attic.base)
      .split('\n')
      .find((each) => each.includes('attic machine'))
    expect(line).toMatch(/^(- )?lib:… "attic machine": .*made here$/)
    // The older ones are there for the pieces that play them, and are offered to nobody.
    expect(text.match(/: a kit of /g)).toHaveLength(1)
    // By its id a piece would go on with this version once there is another one.
    expect(text).toContain('A part plays one with {"sound":"attic machine"}. ')
    expect(text).toContain(
      ' An instrument that was made here is its newest version by its name, and this one by its id. ',
    )
    const sounds = { text: 'snare', from: 'library', limit: 1 }
    const other = await callTool(findSoundsTool, sounds, attic.host)
    expect(other.text).toMatch(/\n\nA part plays one with \{"sound":"lib:[a-z2-7]{12}"\}\. desc/)
  })

  it('is told of and changed as its file is once a person has changed that', async () => {
    const file = join(attic.base, 'home/instruments/attic machine@3.sfz')
    const text = await readFile(file, 'utf8')
    await writeFile(file, text.replace('volume=-2', 'volume=-5.5'))
    const line = '- open hat: "OH 1" (level -5.5)'
    expect(await described('attic machine')).toContain(line)
    expect(
      await attic.said({ from: 'attic machine', change: { drums: { clap: null } } }),
    ).toContain(line)
  })

  it('is the same one under a name that somebody gave it since', async () => {
    const id = (await attic.call({ from: 'evening guitar' })).data?.id as string
    const label = { sound: 'evening guitar', name: 'attic strings' }
    expect((await callTool(labelSound, label, attic.host)).failed).toBeUndefined()
    const lines = await described('evening guitar')
    expect(lines).toContain('- E2: "low e"')
    expect(lines).toContain('- called "attic strings" in the library, as somebody said')
    for (const other of ['attic strings', id]) {
      expect(await described(other)).toBe(lines)
      const softer = { from: other, change: { notes: { E2: { level: -1 } } }, check: true }
      expect(await attic.said(softer)).toMatch(/^"evening guitar" would be an instrument of 2 keys/)
    }
    // It is called so in its next version as well: whoever changed it by that name asks for it by that.
    const softer = { from: 'attic strings', change: { notes: { E2: { level: -1 } } } }
    const { data } = await attic.call(softer)
    expect(data?.version).toBe('evening guitar@2')
    expect(await found('attic strings')).toMatchObject({ sound: { id: data?.id } })
    expect(await described('attic strings')).toContain('- E2: "low e" (level -1)')
    expect((await attic.call({ from: 'attic strings' })).data?.version).toBe('evening guitar@2')
  })

  it('is played by its id once another sound was made under its name', async () => {
    const { data } = await attic.call({ name: 'rain', drums: { kick: 'CP' } })
    const first = data?.id as string
    const sound = { title: 'Rain', layers: { drops: { kind: 'tone', pitch: 880 } } }
    expect((await callTool(makeSound, { sound }, attic.host)).failed).toBeUndefined()
    // A part takes that before what is in the library.
    expect(await found('rain')).toMatchObject({ sound: { id: 'rain@1' } })
    const played = (text: string) => /a part with \{"sound":"([^"]*)"\}/.exec(text)?.[1]
    const softer = { from: 'rain', change: { drums: { kick: { level: -2 } } } }
    expect(played((await attic.call({ from: 'rain' })).text)).toBe(first)
    expect(played((await attic.call({ ...softer, check: true })).text)).toBeUndefined()
    const changed = await attic.call(softer)
    expect(played(changed.text)).toBe(changed.data?.id)
    const { text } = await callTool(describeSoundsTool, { sounds: [first] }, attic.host)
    expect(played(text)).toBe(first)
    // Whoever makes another one can call it something that leads to it.
    const anew = await attic.call({ name: 'rain', drums: { kick: 'CP' } })
    expect(anew.failed).toBe(true)
    expect(anew.text).toContain('Another name is free, such as "my rain"')
  })

  it('is filed and played as its name says, whatever its recordings are called', async () => {
    // All of these recordings lie in a folder that is called after a guitar, or after a machine.
    const notes = { E2: 'low e', A2: 'a hard' }
    const drums = { kick: 'BD 04', 'closed hat': 'CH 1' }
    for (const [sent, family, played] of [
      [{ name: 'loft guitar', notes }, 'guitar', { role: 'chords', hand: 'guitar' }],
      [{ name: 'loft strings', notes }, 'strings', { role: 'pad', hand: 'strings' }],
      [{ name: 'felt piano kit', drums }, 'kit', { role: 'drums', hand: 'drums' }],
      // It says nothing of what it is, and what it is made of does.
      [{ name: 'loft', notes }, 'guitar', { role: 'chords', hand: 'guitar' }],
    ] as const) {
      const { data } = await attic.call(sent)
      expect(attic.library.get(data?.id as string)).toMatchObject({ family: { value: family } })
      expect(await found(sent.name)).toMatchObject({ sound: { name: sent.name, ...played } })
    }
  })
})
