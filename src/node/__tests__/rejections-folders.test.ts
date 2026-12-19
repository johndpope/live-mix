// One person and several folders. What they never want to hear again is kept for
// them, in one home, and what is made gets its name from a folder. So a name can
// be that of another sound: in another folder, or in the same one once the first
// was thrown away and its number was given again. A no is of the very sound that
// they heard, whoever asks for it, and of no other one that has its name.

import { mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as after } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import {
  answerOf,
  beep,
  instrumentIn,
  pianoNotes,
  pieceOf,
  say,
} from '../../headless/__tests__/rejections-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { hostOf, libraryOf } from '../../headless/__tests__/tools-support'
import { upTo, workOf } from '../../headless/__tests__/works-cases'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { type ToolHost } from '../../headless/tools/host'
import { keepVerdict } from '../../headless/tools/keep-verdict'
import { labelSound } from '../../headless/tools/label-sound'
import { makeMusic } from '../../headless/tools/make-music'
import { makeSound } from '../../headless/tools/make-sound'
import { callTool } from '../../headless/tools/tool'
import { trySounds } from '../../headless/tools/try-sounds'
import { type Work } from '../../headless/tools/works'
import { OutputFolder } from '../output'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })
readAssetsFromSource()

/** A folder of the test's own, in which all the others lie, and the home of the one who listens. */
let base: string
let home: string

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2031-04-05T06:07:08Z') })
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-rejections-')))
  home = join(base, 'home')
})

afterEach(async () => {
  vi.useRealTimers()
  await rm(base, { recursive: true })
})

/** A sound effect that rings for so long, which tells it from every other one of its title. */
const soundWork = (ring: number, title: string): Work => ({
  ...workOf(title, 1, 'sound'),
  document: { title, layers: { body: { kind: 'struck', ring } } },
})

/** What asks for something that was made: each says of a sound that was rejected that it was. */
const ASKING = ['listed', 'described', 'told as near', 'played', 'begun from'] as const
type Asking = (typeof ASKING)[number]

/** One folder of theirs, and what is done in it. */
function at(folder: string) {
  const host: ToolHost = {
    ...hostOf(),
    works: new OutputFolder(join(base, folder), '0.1.0'),
    records: diskRecords(home),
  }
  const { works, records } = host
  /** What of all that was made here is offered, each by its newest version that is left. */
  async function offered(): Promise<string[]> {
    const { data } = await callTool(findSoundsTool, { from: 'made' }, host)
    return (data as unknown as { made: { id: string }[] }).made.map(({ id }) => id)
  }
  const says = (args: JsonObject): Promise<string> => answerOf(keepVerdict, args, host)
  return {
    ...{ host, offered, says },
    /** Keeps the next version of a title, with so many variations. */
    make: async (ring: number, { title = 'Door', variations = 1 } = {}): Promise<string> =>
      (
        await works.keep(
          soundWork(ring, title),
          upTo(variations).map((n) => beep(60 + n)),
        )
      ).name,
    /** Takes away all versions of something with their files, as a person does. */
    throwAway: (name: string): Promise<void> => rm(join(base, folder, name), { recursive: true }),
    /** Lets them hear one sound in a trial, and gives what is answered. */
    tried: (sound = 'door@1') => callTool(trySounds, { sounds: [sound], title: 'Doors' }, host),
    /** Who says of this sound that it was rejected. */
    async saidBy(name: string): Promise<Asking[]> {
      const piece = pieceOf({ hit: { sound: name } })
      const change = { layers: { body: { size: 0.5 } } }
      const said: Record<Asking, boolean> = {
        listed: !(await offered()).includes(name.replace(/-\d+$/, '')),
        described: (await answerOf(describeSoundsTool, { sounds: [name] }, host)).includes(
          'they asked never to hear it again',
        ),
        'told as near': !(
          await callTool(describeSoundsTool, { sounds: [name.replace(/@.*/, '@9')] }, host)
        ).text.includes(name.replace(/-\d+$/, '')),
        played: (await answerOf(makeMusic, { piece, check: true }, host)).includes(
          'They asked never to hear this again',
        ),
        'begun from': (
          await callTool(makeSound, { from: name, change, check: true }, host)
        ).text.includes('They asked never to hear this again'),
      }
      return ASKING.filter((each) => said[each])
    },
    /** What is told of all that they rejected, a line each. */
    async rejected(): Promise<string[]> {
      const lines = (await says({})).split('\n')
      const from = lines.indexOf('What they never want to hear again, the newest first:') + 1
      const to = lines.findIndex((line, n) => n >= from && !line.startsWith('- '))
      return from === 0 ? [] : lines.slice(from, to === -1 ? undefined : to)
    },
    /** Keeps a rejection as it was kept before what a sound was made from was kept with it. */
    before: async (id: string, over: JsonObject = {}): Promise<void> => {
      const record = { what: 'sound', id, name: 'Door', why: 'far too shrill', when: '2030-01-01' }
      await records?.keep('rejections', `sound "${id}"`, { ...record, ...over })
    },
  }
}

const kept = async (): Promise<string[]> => (await readdir(join(home, 'rejections'))).sort()

/** What was kept of one of all the rejections. */
const recordAt = async (index = 0): Promise<unknown> => {
  const file = join(home, 'rejections', (await kept())[index])
  return (JSON.parse(await readFile(file, 'utf8')) as JsonObject).record
}

const NO = { reject: ['door@1'], said: 'far too shrill' }
const ON = 'on 2031-04-05'

describe('a sound of another folder that has the name of one that was rejected', () => {
  it('is another one, and nobody says no to it', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    expect(await game.says(NO)).toBe('door@1 "Door" is not offered again ("far too shrill").')
    expect(await game.saidBy('door@1')).toEqual(ASKING)
    expect(await film.saidBy('door@1')).toEqual([])
  })

  it('is told apart from it in the list of all that was rejected', async () => {
    const [game, film, empty] = [at('game'), at('film'), at('empty')]
    await game.make(0.1)
    await film.make(0.6)
    await game.says(NO)
    expect(await game.rejected()).toEqual([`- "door@1": "far too shrill", ${ON}`])
    expect(await film.rejected()).toEqual([
      `- "door@1", which is not the one of that name here: "far too shrill", ${ON}`,
    ])
    expect(await empty.rejected()).toEqual([
      `- "door@1", and nothing of that name is here: "far too shrill", ${ON}`,
    ])
  })

  it.each([
    ['by its name', 'door@1'],
    ['by its title', 'Door'],
    ['by its title without a number', 'door'],
  ])('takes nothing back where it is allowed %s, and says so', async (_, name) => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    await game.says(NO)
    const files = await kept()
    expect((await film.says({ allow: [name] })).split('\n')).toEqual([
      'door@1 "Door" is not rejected, so nothing was changed.',
      'Another door@1 "Door" stays rejected ("far too shrill"): it was made in another folder, or thrown away since.',
    ])
    expect(await kept()).toEqual(files)
    expect(await game.saidBy('door@1')).toEqual(ASKING)
  })

  it('takes nothing back where its title is that of a piece here, and says so', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.host.works.keep(workOf('Door'), [])
    await game.says(NO)
    expect(await film.says({ allow: ['Door'] })).toBe(
      'Another door@1 "Door" stays rejected ("far too shrill"): it was made in another folder, or thrown away since.',
    )
    expect(await game.saidBy('door@1')).toEqual(ASKING)
  })

  it('is rejected by itself, and allowed by itself', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    await game.says(NO)
    expect(await film.says({ reject: ['door@1'], said: 'too dull' })).toBe(
      'door@1 "Door" is not offered again ("too dull").',
    )
    expect(await kept()).toHaveLength(2)
    expect(await film.saidBy('door@1')).toEqual(ASKING)
    expect(await game.rejected()).toEqual(
      expect.arrayContaining([
        `- "door@1": "far too shrill", ${ON}`,
        `- "door@1", which is not the one of that name here: "too dull", ${ON}`,
      ]),
    )
    expect(await film.says({ allow: ['door@1'] })).toBe('door@1 "Door" is offered again.')
    expect(await film.saidBy('door@1')).toEqual([])
    expect(await game.saidBy('door@1')).toEqual(ASKING)
  })

  it('is the same one where the two were made from the same', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.1)
    await game.says(NO)
    expect(await film.saidBy('door@1')).toEqual(ASKING)
    expect(await film.says({ allow: ['door@1'] })).toBe('door@1 "Door" is offered again.')
    expect(await game.saidBy('door@1')).toEqual([])
  })

  it.each([
    ['its name', 'door@1'],
    ['its title', 'Door'],
  ])('is not here at all, and %s allows whatever had that name', async (_, name) => {
    const [game, film, empty] = [at('game'), at('film'), at('empty')]
    await game.make(0.1)
    await film.make(0.6)
    await game.says(NO)
    await film.says({ reject: ['door@1'], said: 'too dull' })
    expect(await empty.says({ allow: [name] })).toBe('door@1 "Door" is offered again.')
    expect(await kept()).toEqual([])
    expect(await game.saidBy('door@1')).toEqual([])
    expect(await film.saidBy('door@1')).toEqual([])
  })
})

describe('a sound that got the number of one that was thrown away', () => {
  it('is another one, and nobody says no to it', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.says(NO)
    await here.throwAway('door')
    expect(await here.make(0.6)).toBe('door@1')
    expect(await here.saidBy('door@1')).toEqual([])
    expect(await here.rejected()).toEqual([
      `- "door@1", which is not the one of that name here: "far too shrill", ${ON}`,
    ])
    // The same recipe once more is the sound that they said it of.
    await here.throwAway('door')
    await here.make(0.1)
    expect(await here.saidBy('door@1')).toEqual(ASKING)
  })
})

/** What asks for one variation: lists have them all as one, and nothing is begun from one alone. */
const OF_ONE: readonly Asking[] = ['described', 'played']
const saidByOne = async ({ saidBy }: ReturnType<typeof at>, name: string): Promise<Asking[]> =>
  (await saidBy(name)).filter((each) => OF_ONE.includes(each))

describe('the recipe of one that was rejected, made again under another number', () => {
  it('is the sound that they said it of, and is told and allowed by the name that it has there', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    for (const ring of [0.6, 0.1]) await film.make(ring)
    await game.says(NO)
    expect(await film.saidBy('door@2')).toEqual(ASKING)
    expect(await film.saidBy('door@1')).toEqual([])
    const { text } = await callTool(findSoundsTool, { from: 'made' }, film.host)
    expect(text).toContain(
      '1 was left out, because it was rejected: door@2 "Door" ("far too shrill"). keep_verdict {"allow":["door@2"]} offers it again.',
    )
    for (const [{ host }, name] of [[game, 'door@1'] as const, [film, 'door@2'] as const]) {
      expect(await answerOf(describeSoundsTool, { sounds: [name] }, host)).toContain(
        `it was rejected ("far too shrill"), ${ON}.`,
      )
    }
    expect(await film.says({ allow: ['door@2'] })).toBe('door@2 "Door" is offered again.')
    expect([await film.saidBy('door@2'), await game.saidBy('door@1')]).toEqual([[], []])
  })

  it('is out in the same folder, where another one has the number of the first by now', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.says(NO)
    await here.throwAway('door')
    for (const ring of [0.6, 0.1]) await here.make(ring)
    expect(await here.offered()).toEqual(['door@1'])
    expect(await here.saidBy('door@2')).toEqual(ASKING)
  })

  it('is out where a piece has its title, so that its name got a number for that', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.host.works.keep(workOf('Door'), [])
    expect(await film.make(0.1)).toBe('door-2@1')
    await game.says(NO)
    expect(await film.saidBy('door-2@1')).toEqual(ASKING)
  })

  it('is told once, with the later word, where it is rejected there as well', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    for (const ring of [0.6, 0.1]) await film.make(ring)
    await game.says(NO)
    await film.says({ reject: ['door@2'], said: 'too dull' })
    expect(await film.rejected()).toEqual([`- "door@2": "too dull", ${ON}`])
    expect(await game.says({ allow: ['Door'] })).toBe('door@1 "Door" is offered again.')
    expect(await kept()).toEqual([])
  })

  it('is out with the variations that were rejected of the first, and with no other', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    for (const ring of [0.6, 0.1]) await film.make(ring, { variations: 3 })
    await game.says({ reject: ['door@1-2'], said: 'this one squeaks' })
    expect(await saidByOne(film, 'door@2-2')).toEqual(OF_ONE)
    expect(await saidByOne(film, 'door@2-3')).toEqual([])
    expect(await saidByOne(film, 'door@1-2')).toEqual([])
    const playing = { piece: pieceOf({ hit: { sound: 'door@2' } }), check: true }
    expect(await answerOf(makeMusic, playing, film.host)).toContain(
      'door@2 plays door@2-2 too, which was rejected ("this one squeaks"); door@2-1 and door@2-3 are left',
    )
    expect(await film.says({ allow: ['door@2'] })).toBe(
      'door@2 "Door" is not rejected, so nothing was changed. 1 of it is still left out, because it was rejected: door@2-2 "Door" ("this one squeaks"). keep_verdict {"allow":["door@2-2"]} offers it again.',
    )
  })

  it('has those of its variations left in that were allowed of the first', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    for (const ring of [0.6, 0.1]) await film.make(ring, { variations: 3 })
    await game.says(NO)
    expect(await answerOf(describeSoundsTool, { sounds: ['door@2-3'] }, film.host)).toContain(
      `it was rejected with door@2 "Door" ("far too shrill"), ${ON}.`,
    )
    await game.says({ allow: ['door@1-3'] })
    expect(await answerOf(describeSoundsTool, { sounds: ['door@2'] }, film.host)).toContain(
      `it was rejected ("far too shrill"), ${ON}, but for door@2-3 "Door".`,
    )
    expect(await saidByOne(film, 'door@2-3')).toEqual([])
    // One is allowed by the name that it has there as well.
    await film.says({ allow: ['door@2-2'] })
    expect(await saidByOne(game, 'door@1-2')).toEqual([])
    expect(await saidByOne(game, 'door@1-1')).toEqual(OF_ONE)
  })
})

describe('one of the variations of a sound', () => {
  it('is rejected in its folder alone', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    await film.make(0.6, { variations: 3 })
    await game.says({ reject: ['door@1-2'], said: 'this one squeaks' })
    expect(await saidByOne(game, 'door@1-2')).toEqual(OF_ONE)
    expect(await saidByOne(game, 'door@1-3')).toEqual([])
    expect(await saidByOne(film, 'door@1-2')).toEqual([])
  })

  it('is no part of what has the name of its version in another folder', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    await film.make(0.6, { variations: 3 })
    await game.says({ reject: ['door@1-2'], said: 'this one squeaks' })
    const none = 'door@1 "Door" is not rejected, so nothing was changed.'
    expect(await film.says({ allow: ['door@1'] })).toBe(none)
    expect(await game.says({ allow: ['door@1'] })).toBe(
      `${none} 1 of it is still left out, because it was rejected: door@1-2 "Door" ("this one squeaks"). keep_verdict {"allow":["door@1-2"]} offers it again.`,
    )
  })

  it('is out where all of them were rejected, in that folder alone', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    await film.make(0.6, { variations: 3 })
    await game.says(NO)
    // What was made there is told apart from it by what of it was rejected.
    await film.says({ reject: ['door@1-3'], said: 'this one squeaks' })
    expect(await saidByOne(game, 'door@1-2')).toEqual(OF_ONE)
    expect(await saidByOne(film, 'door@1-2')).toEqual([])
  })

  it('is left in where all of them were rejected, in its folder alone', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    await film.make(0.6, { variations: 3 })
    await game.says(NO)
    await film.says(NO)
    await game.says({ allow: ['door@1-2'] })
    expect(await saidByOne(game, 'door@1-2')).toEqual([])
    expect(await saidByOne(game, 'door@1-3')).toEqual(OF_ONE)
    expect(await saidByOne(film, 'door@1-2')).toEqual(OF_ONE)
  })

  it('is left in where it is allowed from a folder that has nothing of that name', async () => {
    const [game, empty] = [at('game'), at('empty')]
    await game.make(0.1, { variations: 3 })
    await game.says({ reject: ['door@1-3'], said: 'this one squeaks' })
    await game.says(NO)
    expect(await empty.says({ allow: ['door@1-3'] })).toBe(
      'door@1-3 "Door" is offered again. The rest of door@1 "Door" stays out.',
    )
    expect(await saidByOne(game, 'door@1-3')).toEqual([])
    expect(await saidByOne(game, 'door@1-2')).toEqual(OF_ONE)
  })

  it('leaves nothing of its version to offer once each of the others was rejected too', async () => {
    const here = at('here')
    await here.make(0.1)
    for (const ring of [0.2, 0.3]) await here.make(ring, { variations: 2 })
    await here.says({ reject: ['door@3-1', 'door@2-1', 'door@2-2'], said: 'it squeaks' })
    expect(await here.offered()).toEqual(['door@3'])
    await here.says({ reject: ['door@3-2'], said: 'it rattles' })
    expect(await here.offered()).toEqual(['door@1'])
    const { text } = await callTool(findSoundsTool, { text: 'door' }, here.host)
    expect(text).toContain(
      '1 was left out, because it was rejected: door@3-1 "Door" ("it squeaks"). door@3-2 "Door" ("it rattles") was rejected as well. keep_verdict {"allow":["door@3-1"]} offers it again.',
    )
    await here.says({ allow: ['door@3-1'] })
    expect(await here.offered()).toEqual(['door@3'])
  })

  it('is left in of a rejection that was kept before, in its folder alone', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1, { variations: 3 })
    await film.make(0.6, { variations: 3 })
    await game.before('door@1')
    await game.says({ allow: ['door@1-2'] })
    expect(await saidByOne(game, 'door@1-2')).toEqual([])
    expect(await saidByOne(film, 'door@1-2')).toEqual(OF_ONE)
  })
})

describe('a rejection that was kept before what the sound was made from was kept with it', () => {
  it('counts for whatever has that name, as it did', async () => {
    const [game, film, empty] = [at('game'), at('film'), at('empty')]
    await game.make(0.1)
    await film.make(0.6)
    await game.before('door@1')
    expect(await game.saidBy('door@1')).toEqual(ASKING)
    expect(await film.saidBy('door@1')).toEqual(ASKING)
    for (const { rejected } of [game, film, empty]) {
      expect(await rejected()).toEqual(['- "door@1": "far too shrill", on 2030-01-01'])
    }
  })

  it('is lifted by what has that name here', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    await game.before('door@1')
    expect(await film.says({ allow: ['door@1'] })).toBe('door@1 "Door" is offered again.')
    expect(await kept()).toEqual([])
    expect(await game.saidBy('door@1')).toEqual([])
  })

  it('is of the sound that is here once that is rejected again, and keeps its reason', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    await game.before('door@1')
    expect(await game.says({ reject: ['door@1'] })).toContain('"far too shrill"')
    expect(await kept()).toHaveLength(1)
    expect(await recordAt()).toMatchObject({ id: 'door@1', why: 'far too shrill' })
    expect(await game.saidBy('door@1')).toEqual(ASKING)
    expect(await film.saidBy('door@1')).toEqual([])
  })

  it('is told to be of that one alone from then on, once it is rejected again', async () => {
    const [game, film] = [at('game'), at('film')]
    await game.make(0.1)
    await film.make(0.6)
    await game.before('door@1')
    const no = 'door@1 "Door" is not offered again ("too dull").'
    expect(await film.says({ reject: ['door@1'], said: 'too dull' })).toBe(
      `${no} It was rejected already ("far too shrill"), and this takes the place of that. What an earlier live-mix kept against door@1 is of this one alone now: another door@1, in another folder, is offered again until it is rejected there.`,
    )
    expect(await film.says({ reject: ['door@1'], said: 'too dull' })).toBe(
      `${no} That was said already, and stays.`,
    )
    // What comes with the package is the same one in every folder.
    expect(await film.says({ reject: ['owl'], said: 'too shrill' })).toBe(
      'owl is not offered again ("too shrill").',
    )
    expect(await film.says({ reject: ['owl'], said: 'far too shrill' })).toBe(
      'owl is not offered again ("far too shrill"). It was rejected already ("too shrill"), and this takes the place of that.',
    )
  })

  it('ends what was allowed of it once it is rejected again, and says so', async () => {
    const here = at('here')
    await here.make(0.1, { variations: 2 })
    await here.before('door@1', { except: [{ what: 'sound', id: 'door@1-2', name: 'Door' }] })
    expect(await saidByOne(here, 'door@1-2')).toEqual([])
    expect(await here.says({ reject: ['door@1'], said: 'too dull' })).toContain(
      'That ends what was allowed of it: door@1-2 "Door".',
    )
    expect(await saidByOne(here, 'door@1-2')).toEqual(OF_ONE)
  })

  it('stays where another sound that had its name is rejected by its number in a trial', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await here.throwAway('door')
    await here.make(0.6)
    await here.before('door@1')
    await here.says({ of: 'doors@1', reject: ['1'], said: 'it slams' })
    expect(await kept()).toHaveLength(2)
    expect(await here.saidBy('door@1')).toEqual(ASKING)
  })
})

describe('a title with several versions', () => {
  it('goes by the newest one that was not rejected in this folder', async () => {
    const [game, film] = [at('game'), at('film')]
    for (const ring of [0.1, 0.2]) await game.make(ring)
    for (const ring of [0.6, 0.7]) await film.make(ring)
    await game.says({ reject: ['door@2'], said: 'too dull' })
    expect([await game.offered(), await film.offered()]).toEqual([['door@1'], ['door@2']])
    await film.says({ reject: ['door@2'], said: 'too long' })
    expect([await game.offered(), await film.offered()]).toEqual([['door@1'], ['door@1']])
    await game.says(NO)
    expect([await game.offered(), await film.offered()]).toEqual([[], ['door@1']])
  })

  it('is opened no more than it was where nothing says what a version was made from', async () => {
    const here = at('here')
    for (const ring of [0.1, 0.2]) await here.make(ring)
    const open = vi.spyOn(here.host.works, 'open')
    const openedFor = async (ask: () => Promise<unknown>): Promise<string[]> => {
      open.mockClear()
      await ask()
      return open.mock.calls.map(([name]) => name)
    }
    const playing = { piece: pieceOf({ hit: { sound: 'door@1' } }), check: true }
    const play = (): Promise<string> => answerOf(makeMusic, playing, here.host)
    const [offered, played] = [await openedFor(here.offered), await openedFor(play)]
    // The list opens the one it names, to tell the notes in it, and nothing for the rejections.
    expect(offered).toEqual(['door@2'])
    // What was rejected before is asked for by its name alone.
    await here.before('door@1')
    expect(await openedFor(here.offered)).toEqual(offered)
    expect(await openedFor(play)).toEqual(played)
    await here.says({ allow: ['door@1'] })
    // Nor does it matter what was rejected of something else.
    await here.make(0.3, { title: 'Glass' })
    await here.says({ reject: ['glass@1'], said: 'it rings' })
    expect(await openedFor(here.offered)).toEqual(offered)
    expect(await openedFor(play)).toEqual(played)
    // Nor what was rejected before of a variation of another version.
    await here.before('door@3-2')
    expect(await openedFor(here.offered)).toEqual(offered)
    expect(await openedFor(play)).toEqual(played)
  })
})

describe('a trial of a sound that was made here', () => {
  /** Makes the first trial one of before it kept what a sound was made from. */
  async function withNoDigest(): Promise<void> {
    const file = join(base, 'here', 'doors', 'doors@1.json')
    const text = await readFile(file, 'utf8')
    expect(text).toContain('"digest"')
    await writeFile(file, text.replaceAll(/"digest": *"\w+",/g, ''))
  }

  it('is another one for another sound of that name, and the same one for the same', async () => {
    const here = at('here')
    await here.make(0.1)
    const { text, data } = await here.tried()
    expect(text).toContain('doors@1 is made: 1 sound')
    const { sounds } = data as unknown as { sounds: JsonObject[] }
    const seconds = expect.any(Number) as number
    expect(sounds).toEqual([{ number: 1, id: 'door@1', name: 'Door', from: seconds, to: seconds }])
    await here.throwAway('door')
    await here.make(0.6)
    expect((await here.tried()).text).toContain('doors@2 is made: 1 sound')
    await here.throwAway('door')
    await here.make(0.1)
    expect((await here.tried()).text).toContain('It is the same as doors@1, so nothing was made')
  })

  it('has the sound that they heard rejected by its number, and none that has its name now', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await here.throwAway('door')
    await here.make(0.6)
    const no = { of: 'doors@1', reject: ['1'], said: 'it slams' }
    expect((await here.says(no)).split('\n')).toContain(
      'door@1 "Door" is not offered again ("it slams"). What is called door@1 here is another sound by now, and is still offered.',
    )
    expect(await here.saidBy('door@1')).toEqual([])
    await here.throwAway('door')
    await here.make(0.1)
    expect(await here.saidBy('door@1')).toEqual(ASKING)
  })

  it('does not say that what has its name now is offered, where that was rejected before', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await here.throwAway('door')
    await here.make(0.6)
    await here.says(NO)
    const no = { of: 'doors@1', reject: ['1'], said: 'it slams' }
    expect((await here.says(no)).split('\n')).toContain(
      'door@1 "Door" is not offered again ("it slams"). What is called door@1 here is another sound by now.',
    )
  })

  it('has none rejected that the same call allows by its name, also once that was thrown away', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await here.throwAway('door')
    await expect(here.says({ of: 'doors@1', reject: ['1'], allow: ['door@1'] })).rejects.toThrow(
      'door@1 "Door" is in "reject" and in "allow". Leave it out of one.',
    )
    expect(await here.rejected()).toEqual([])
  })

  it('has what they did not like in it told of that sound alone once it is offered again', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await here.says({ of: 'doors@1', wrong: ['1'], said: 'it slams' })
    await here.says(NO)
    const again = 'door@1 "Door" is offered again.'
    expect((await here.says({ allow: ['door@1'] })).split('\n')).toEqual([
      again,
      expect.stringMatching(/^What they said against number 1 of doors@1 stays/),
    ])
    await here.throwAway('door')
    await here.make(0.6)
    await here.says(NO)
    expect(await here.says({ allow: ['door@1'] })).toBe(again)
  })

  it('has what they did not like in it told of no sound of another folder that has the name', async () => {
    const [here, film, empty] = [at('here'), at('film'), at('empty')]
    await here.make(0.1)
    await film.make(0.6)
    await here.tried()
    await here.says({ of: 'doors@1', wrong: ['1'], said: 'it slams' })
    const again = 'door@1 "Door" is offered again.'
    await film.says(NO)
    expect(await film.says({ allow: ['door@1'] })).toBe(again)
    // Where nothing has the name it is allowed wherever it was made.
    await here.says(NO)
    expect((await empty.says({ allow: ['door@1'] })).split('\n')).toEqual([
      again,
      'What they said against number 1 of doors@1 in another folder stays.',
    ])
  })

  it('has that told by the name where it was made before what they heard was kept', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    await withNoDigest()
    await here.says({ of: 'doors@1', wrong: ['1'], said: 'it slams' })
    await here.says(NO)
    expect((await here.says({ allow: ['door@1'] })).split('\n')).toEqual([
      'door@1 "Door" is offered again.',
      expect.stringMatching(/^What they said against number 1 of doors@1 stays/),
    ])
  })

  it('goes by the name where it was made before that was kept, and is made anew', async () => {
    const [here, film] = [at('here'), at('film')]
    await here.make(0.1)
    await film.make(0.6)
    await here.tried()
    await withNoDigest()
    expect((await here.tried()).text).toContain('doors@2 is made: 1 sound')
    const no = { of: 'doors@1', reject: ['1'], said: 'it slams' }
    expect(await here.says(no)).toContain('door@1 "Door" is not offered again ("it slams").')
    expect(await recordAt()).not.toHaveProperty('digest')
    expect(await here.saidBy('door@1')).toEqual(ASKING)
    expect(await film.saidBy('door@1')).toEqual(ASKING)
  })

  it('has none liked and rejected in one call, and says no more than that, whenever it was made', async () => {
    const here = at('here')
    await here.make(0.1)
    await here.tried()
    const both = { of: 'doors@1', liked: ['1'], reject: ['door@1'] }
    const wrong = new Error(
      'Nothing was kept:\n- 1 is in "liked" and in "reject". Send it in one of the two.',
    )
    await expect(here.says(both)).rejects.toThrow(wrong)
    await withNoDigest()
    await expect(here.says(both)).rejects.toThrow(wrong)
  })
})

describe('two programs that keep something of one rejection at the same moment', () => {
  // A disk has the time of day of its own, by which it is seen how old a file is.
  beforeEach(() => void vi.useRealTimers())

  it('lose nothing of what either of them was told', async () => {
    const programs = [at('game'), at('game'), at('film')]
    await programs[0].says({ reject: ['felt-piano'], whole: 'instrument', said: 'no piano' })
    const presets = ['Bare', 'Hall', 'Intimate']
    await Promise.all(
      programs.map(({ says }, index) => says({ allow: [`felt-piano: ${presets[index]}`] })),
    )
    expect(await kept()).toHaveLength(1)
    const { except } = (await recordAt()) as { except: { preset: string }[] }
    expect(except.map(({ preset }) => preset).sort()).toEqual(presets)
  })

  it('lose nothing where one of them is told by a label', async () => {
    const notes = pianoNotes('Old Piano', 'Piano', 100)
    const library = libraryOf({ [join(base, 'Packs')]: notes })
    const one = hostOf({ library, records: diskRecords(home) })
    const sound = await instrumentIn(library, 'Piano')
    await answerOf(labelSound, { sound, rejected: 'it hums' }, one)

    let isKeeping = (): void => undefined
    const begun = new Promise<void>((resolve) => (isKeeping = resolve))
    const records = diskRecords(home)
    const keep: typeof records.keep = async (...its) => {
      isKeeping()
      await after(150)
      await records.keep(...its)
    }
    const other = hostOf({ library, records: { ...records, keep } })
    const labelled = answerOf(labelSound, { sound, rejected: 'it clicks' }, other)
    await begun
    const { id } = notes[3].found
    await say(one, { allow: [id] })
    await labelled
    expect(await recordAt()).toMatchObject({ why: 'it clicks', except: [{ what: 'sound', id }] })
  })

  it('write nothing for what was not rejected, and say so where they cannot write either', async () => {
    const game = at('game')
    await game.make(0.1)
    const said = 'door@1 "Door" is not rejected, so nothing was changed.'
    expect(await game.says({ allow: ['door@1'] })).toBe(said)
    expect(await readdir(base)).toEqual(['game'])
    await symlink('/no such disk/home', home)
    expect(await game.says({ allow: ['door@1'] })).toBe(said)
  })
})
