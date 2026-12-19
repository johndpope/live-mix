// What was rejected, where files and folders move about. A folder is rejected
// with what lies in it now, wherever that was before, and it stays rejected
// wherever the folder that was named to the library has gone since.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { madeId, madePlace } from '../../library/__tests__/made-sounds'
import { type LibraryInstrument } from '../../library/types'
import { type ToolHost } from '../tools/host'
import { memoryRecords } from '../tools/records'
import { rejectedList } from '../tools/say-rejected'
import {
  beep,
  instrumentIn,
  keptIn,
  kicks,
  liftIn,
  NOTES,
  pianoNotes,
  pieceOf,
  type Said,
  say,
  searched,
  toldOfPiece,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import {
  type Disk,
  type Filed,
  filed,
  type FiledInstrument,
  hostOf,
  kitOf,
  libraryOf,
  listed,
} from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'

/** A host whose folders are these. With the records of another one it is the same a while later. */
const hostWith = (disk: Disk, { records = memoryRecords() }: Partial<ToolHost> = {}): ToolHost =>
  hostOf({ library: libraryOf(disk), records })

/** What is offered of a person's own. */
const offered = async (host: ToolHost, text: string): Promise<readonly string[]> =>
  (await searched(host, { text, from: 'library', limit: 40 })).own

/** What rejected an instrument itself. One that plays nothing but recordings that are out goes with those, and has none of these. */
const turnedDown = async (host: ToolHost, id: string): Promise<readonly string[]> =>
  (await rejectedIn(host)).anywhere({ id }).map(({ name }) => name)

/** The place that a file was in until it was moved or deleted. A library keeps it, and marks it. */
const leftAt = (path: string, { found, audio }: Filed): Filed => ({
  found: { ...found, place: madePlace(path, { away: true }) },
  audio,
})

describe('a file that lay elsewhere before', () => {
  const dull = filed('Old Piano/Piano dull.wav', beep(60))
  const tinny = filed('Old Piano/Piano tinny.wav', beep(64))
  const warm = filed('Upright/Piano warm.wav', beep(62))
  const all: Said = { reject: ['Old Piano'], whole: 'folder', said: 'like a toy' }

  it('goes with the folder that it is in now, where that was renamed', async () => {
    const host = hostWith({
      [SAMPLES]: [
        ...[dull, leftAt('Keys/Piano dull.wav', dull)],
        ...[tinny, leftAt('Keys/Piano tinny.wav', tinny), warm],
      ],
    })
    expect(await say(host, all)).toBe(
      `Nothing in the folder "${SAMPLES}/Old Piano" is offered again ("like a toy"). That leaves out 2 sounds now, and what comes into it later too.`,
    )
    expect(await offered(host, 'piano')).toEqual([warm.found.id])
    const [passed, taken] = [`${dull.found.id} "Piano dull"`, `${warm.found.id} ("Piano warm")`]
    expect(await toldOfPiece(host, pieceOf({ keys: { sound: 'piano' } }))).toContain(
      `"piano" would be ${passed}, which was rejected with the folder "Old Piano" ("like a toy"): keep_verdict {"allow":["${dull.found.id}"]} offers it again. The next nearest was taken: ${taken}`,
    )
  })

  it('is left out once it is moved into a folder that was rejected', async () => {
    const before = filed('Loose/Piano dull.wav', beep(60))
    const host = hostWith({ [SAMPLES]: [before, tinny, warm] })
    await say(host, all)
    expect(await offered(host, 'piano')).toContain(before.found.id)

    const later = hostWith(
      { [SAMPLES]: [dull, leftAt('Loose/Piano dull.wav', dull), tinny, warm] },
      host,
    )
    expect(await offered(later, 'piano')).toEqual([warm.found.id])
  })

  it('is not offered from the folder where a copy of it was deleted', async () => {
    const host = hostWith({
      [SAMPLES]: [dull, leftAt('Copies/Piano dull.wav', dull), tinny, warm],
    })
    const said = await say(host, { ...all, reject: [dull.found.id] })
    expect(said).toContain('That leaves out 2 sounds now')
    expect(said).not.toContain('still offered')
    expect(await offered(host, 'piano')).toEqual([warm.found.id])
  })

  it('is of no series any more in the folder that it has left', async () => {
    const [kick, snare] = [filed('Drums/Kick 1.wav', beep(36)), filed('Loose/Snare.wav', beep(50))]
    const host = hostWith({ [SAMPLES]: [kick, leftAt('Loose/Kick 1.wav', kick), snare] })
    await say(host, { reject: ['Kick #'], whole: 'series', said: 'dull' })
    expect(await keptIn(host)).toMatchObject([{ what: 'series', id: 'Drums' }])
  })

  it('is still in its folder where nothing of that can be reached', async () => {
    const away = [dull, tinny].map((its) => leftAt(its.found.place.path, its))
    const host = hostWith({ [SAMPLES]: [...away, warm] })
    expect(await say(host, all)).toContain('That leaves out 2 sounds now')
    expect(await offered(host, 'piano')).toEqual([warm.found.id])
  })
})

describe('a folder of the library that lies elsewhere now', () => {
  const [ONE, TWO] = ['/Volumes/One/Samples', '/Volumes/Two/Sounds']
  const files = [...kicks('Kicks', ['1', '2', 'Round'], 1), ...kicks('Dry', ['4'], 4)]

  it.each<{ what: string; said: Said; called: string; now: string; left: readonly number[] }>([
    {
      ...{ what: 'a folder in it', said: { reject: [`${ONE}/Kicks`], whole: 'folder' } },
      ...{ called: 'the folder "Kicks"', now: `${TWO}/Kicks`, left: [4] },
    },
    {
      ...{ what: 'a series in it', said: { reject: [madeId(1)], whole: 'series' } },
      ...{ called: 'the series "Kick #"', now: `${TWO}/Kicks/Kick #`, left: [3, 4] },
    },
    {
      ...{ what: 'all of it', said: { reject: [ONE], whole: 'folder' } },
      ...{ called: 'the folder "Sounds"', now: TWO, left: [] },
    },
  ])('keeps what was said of $what', async ({ said, called, now, left }) => {
    const host = hostWith({ [ONE]: files })
    await say(host, { ...said, said: 'too soft' })
    const later = hostWith({ [TWO]: files }, host)
    const { text, own } = await searched(later, { text: 'kick', from: 'library' })
    expect([...own].sort()).toEqual(left.map(madeId))
    expect(text).toContain(`rejected: ${called} ("too soft")`)
    // It is offered again by where it is now.
    expect(liftIn(text)).toEqual({ allow: [now] })
    await say(later, liftIn(text))
    expect(await offered(later, 'kick')).toHaveLength(4)
    expect(await keptIn(later)).toEqual([])
  })

  it.each<readonly [when: string, isOut: boolean]>([
    ['as the rest was rejected', false],
    ['after it was rejected itself', true],
  ])('keeps what of it was offered all the same: %s', async (_, isOut) => {
    const host = hostWith({ [ONE]: files })
    if (isOut) await say(host, { reject: [`${ONE}/Dry`], said: 'too dry' })
    await say(host, { reject: [ONE], whole: 'folder', said: 'too soft', allow: [`${ONE}/Dry`] })
    const later = hostWith({ [TWO]: files }, host)
    expect(await offered(later, 'kick')).toEqual([madeId(4)])
  })

  it('is known again by some of what lies in it, however much that is', async () => {
    const host = hostWith({ [ONE]: kicks('Kicks', NOTES, 1) })
    await say(host, { reject: [ONE], whole: 'folder' })
    const [{ holds = [] }] = await keptIn(host)
    expect(holds.length).toBeGreaterThan(1)
    expect(holds.length).toBeLessThan(NOTES.length)
  })

  it('is known again where the sound that named a folder in it is gone', async () => {
    const host = hostWith({ [ONE]: files })
    await say(host, { reject: [madeId(1)], whole: 'folder', said: 'too soft' })
    const later = hostWith({ [TWO]: files.slice(1) }, host)
    expect(await offered(later, 'kick')).toEqual([madeId(4)])
  })

  it('is said to be rejected once more, and is so once', async () => {
    const host = hostWith({ [ONE]: files })
    await say(host, { reject: [ONE], whole: 'folder', said: 'too soft' })
    const later = hostWith({ [TWO]: files }, host)
    await say(later, { reject: [TWO], whole: 'folder', said: 'much too soft' })
    expect(await keptIn(later)).toMatchObject([{ within: TWO, id: '', why: 'much too soft' }])
  })
})

describe('what a rejected folder is known again by', () => {
  const kit = kitOf('Kits/Soft.sfz', [
    [36, 1],
    [38, 2],
  ])
  const all: Said = { reject: [SAMPLES], whole: 'folder', said: 'too soft' }

  it.each<readonly [what: string, allow: string, holds: readonly string[]]>([
    ['of a folder', `${SAMPLES}/Dry`, [...[1, 2, 3].map(madeId), kit.instrument.id]],
    ['of a series', `${SAMPLES}/Kicks/Kick #`, [...[3, 4].map(madeId), kit.instrument.id]],
    ['of a sound', madeId(4), [...[1, 2, 3].map(madeId), kit.instrument.id]],
    ['of an instrument with all that it plays', kit.instrument.id, [3, 4].map(madeId)],
  ])('is nothing %s that they allowed in it', async (_, allow, holds) => {
    const files = [...kicks('Kicks', ['1', '2', 'Round'], 1), ...kicks('Dry', ['4'], 4), kit]
    const host = hostWith({ [SAMPLES]: files })
    await say(host, { ...all, allow: [allow] })
    const [kept] = await keptIn(host)
    expect([...(kept.holds ?? [])].sort()).toEqual([...holds].sort())
  })

  it('stays what it was once all that is left in it was allowed', async () => {
    const host = hostWith({
      [SAMPLES]: [...kicks('Old', ['1', '2'], 1), ...kicks('New', ['3'], 3)],
    })
    await say(host, { ...all, allow: [`${SAMPLES}/Old`] })
    await say(host, { allow: [`${SAMPLES}/New`] })
    expect(await keptIn(host)).toMatchObject([{ holds: [madeId(3)] }])
  })

  it('is read without what they allowed, where an earlier version kept that among the rest', async () => {
    const [good, rest] = [kicks('Good', ['1', '2', '3'], 1), kicks('Rest', ['4', '5', '6'], 4)]
    const host = hostWith({ [SAMPLES]: [...good, ...rest] })
    await say(host, { ...all, allow: [`${SAMPLES}/Good`] })
    const [{ name, record }] = (await host.records?.all('rejections')) ?? []
    const holds = [...good, ...rest].map(({ found }) => found.id)
    await host.records?.keep('rejections', name, { ...record, holds })

    const moved = good.map(({ found }, index) =>
      listed(found.place.path.replace('Good/', ''), { number: index + 1, seconds: 0.4 }),
    )
    expect(await offered(hostWith({ '/home/me/Good': moved }, host), 'kick')).toHaveLength(3)
    const later: readonly Disk[] = [
      { '/home/me/Sounds': [...good, ...rest] },
      { '/home/me/Mine': moved, '/home/me/Other': rest },
    ]
    for (const disk of later) {
      const left = await offered(hostWith(disk, host), 'kick')
      expect([...left].sort()).toEqual([1, 2, 3].map(madeId))
    }
  })

  it('is read without what an instrument plays that they allowed, where that was not kept with it', async () => {
    const [good, rest] = [kicks('Good', ['1', '2'], 1), kicks('Rest', ['4', '5'], 4)]
    const host = hostWith({ [SAMPLES]: [...good, ...rest, kit] })
    await say(host, { ...all, allow: [kit.instrument.id] })
    const [{ name, record }] = (await host.records?.all('rejections')) ?? []
    const holds = [...good, ...rest].map(({ found }) => found.id)
    const except = [{ what: 'instrument', id: kit.instrument.id, name: 'Soft' }]
    await host.records?.keep('rejections', name, { ...record, holds, except })

    // Another one that comes into the new folder of these was never rejected.
    const moved = hostWith({ '/home/me/Good': [...good, ...kicks('Good', ['7'], 7), kit] }, host)
    expect([...(await offered(moved, 'kick'))].sort()).toEqual([1, 2, 7].map(madeId))
  })
})

describe('a folder that was taken out of the library', () => {
  const [ONE, TWO, THREE] = ['One', 'Two', 'Three'].map((name) => `/home/me/${name}`)
  const disk: Disk = {
    [ONE]: kicks('Hits', ['1'], 1),
    [TWO]: kicks('Kicks', ['1', '2'], 11),
    [THREE]: kicks('Kicks', ['1', '2', '3'], 21),
  }

  it('leaves nothing of what was said of it to the next one, which goes by the same id', async () => {
    const library = libraryOf(disk, [ONE, TWO])
    const host = hostOf({ library })
    await say(host, { reject: [`${TWO}/Kicks`], whole: 'folder', said: 'too soft' })
    const [, two] = library.folders()
    await library.forget(TWO)
    await library.add(THREE)
    const [, three] = library.folders()
    expect(three).toMatchObject({ id: two.id, path: THREE })
    expect([...(await offered(host, 'kick'))].sort()).toEqual([1, 21, 22, 23].map(madeId).sort())

    // Named again, it is what it was.
    await library.add(TWO)
    expect(await offered(host, 'kick')).toHaveLength(4)
  })

  it('leaves it to none that has only half of what lay there, in a folder of the same name', async () => {
    const pack = [...kicks('Kicks', ['1'], 1), ...kicks('Kicks', ['7', '8'], 7)]
    const library = libraryOf({ [ONE]: kicks('Kicks', ['1', '2'], 1), [TWO]: pack }, [ONE])
    const host = hostOf({ library })
    await say(host, { reject: [`${ONE}/Kicks`], whole: 'folder', said: 'too soft' })
    await library.forget(ONE)
    await library.add(TWO)
    expect([...(await offered(host, 'kick'))].sort()).toEqual([1, 7, 8].map(madeId).sort())
    // Where the first is there again, only what lies in it alone is out.
    await library.add(ONE)
    expect([...(await offered(host, 'kick'))].sort()).toEqual([1, 7, 8].map(madeId).sort())
  })

  const KEYS = `${SAMPLES}/Keys`
  /** The same files, as they lie from each of two folders on: from the one over the other, and from that. */
  const NESTED: Disk = {
    [SAMPLES]: [
      ...[...kicks('Keys/Old', ['1', '2'], 1), ...kicks('Keys/New', ['3'], 3)],
      ...kicks('Loose', ['4'], 4),
    ],
    [KEYS]: [...kicks('Old', ['1', '2'], 1), ...kicks('New', ['3'], 3)],
  }
  it.each<{ what: string; said: Said; first: string; at: string; left: readonly number[] }>([
    {
      ...{ what: 'a folder in it', said: { reject: [`${KEYS}/Old`], whole: 'folder' } },
      ...{ first: KEYS, at: `${KEYS}/Old`, left: [3, 4] },
    },
    {
      ...{ what: 'a folder in it', said: { reject: [`${KEYS}/Old`], whole: 'folder' } },
      ...{ first: SAMPLES, at: `${KEYS}/Old`, left: [3] },
    },
    {
      ...{ what: 'a series in it', said: { reject: [madeId(1)], whole: 'series' } },
      ...{ first: KEYS, at: `${KEYS}/Old/Kick #`, left: [3, 4] },
    },
    {
      ...{ what: 'a series in it', said: { reject: [madeId(1)], whole: 'series' } },
      ...{ first: SAMPLES, at: `${KEYS}/Old/Kick #`, left: [3] },
    },
    {
      ...{ what: 'all of it', said: { reject: [KEYS], whole: 'folder' } },
      ...{ first: KEYS, at: KEYS, left: [4] },
    },
    {
      ...{ what: 'all of it', said: { reject: [SAMPLES], whole: 'folder' } },
      ...{ first: SAMPLES, at: SAMPLES, left: [] },
    },
  ])(
    'keeps what was said of $what where another is named in the place of $first, by the same id',
    async ({ said, first, at, left }) => {
      const then = first === KEYS ? SAMPLES : KEYS
      const library = libraryOf(NESTED, [first])
      const host = hostOf({ library })
      await say(host, { ...said, said: 'too soft' })
      const [one] = library.folders()
      await library.forget(first)
      await library.add(then)
      expect(library.folders()).toMatchObject([{ id: one.id, path: then }])

      const { text, own } = await searched(host, { text: 'kick', from: 'library' })
      expect([...own].sort()).toEqual(left.map(madeId))
      expect(liftIn(text)).toEqual({ allow: [at] })
      expect((await rejectedList(host)).join('\n')).toContain(`"${at}"`)
      await say(host, liftIn(text))
      expect(await offered(host, 'kick')).toHaveLength(then === SAMPLES ? 4 : 3)
    },
  )
})

describe('an instrument with a file of its own', () => {
  const HITS = kicks('Kicks', ['1', '2', '3', '4'], 1)
  const KEYS = [36, 38, 40].map((key, index) => [key, index + 1] as const)
  const NOW = madeId(99)
  const SEARCH = { in: SAMPLES, kind: 'instrument', from: 'library' }

  /** A kit once something in its file is another: it has another id for that. */
  const changed = (
    keys: typeof KEYS = KEYS,
    now: Partial<LibraryInstrument> = {},
  ): FiledInstrument => {
    const { path, instrument } = kitOf('Kits/Soft.sfz', keys)
    return { path, instrument: { ...instrument, id: NOW, ...now } }
  }

  /** The host a while after something was said of a kit: these files have come in its place since. */
  async function later(
    said: (kit: string) => Said,
    ...files: readonly (Filed | FiledInstrument)[]
  ): Promise<ToolHost> {
    const library = libraryOf({ [SAMPLES]: [...HITS, kitOf('Kits/Soft.sfz', KEYS)] })
    const host = hostOf({ library })
    await say(host, said(await instrumentIn(library, 'Soft')))
    return hostWith({ [SAMPLES]: [...HITS, ...files] }, host)
  }

  it.each<readonly [how: string, keys: typeof KEYS, left: readonly number[]]>([
    ['plays the same recordings', KEYS, [4]],
    ['plays one more', [...KEYS, [42, 4]], []],
    ['plays most of them', KEYS.slice(1), [4]],
  ])(
    'stays rejected with what it plays once its file is changed and %s, and comes back by its name',
    async (_, keys, left) => {
      const host = await later((kit) => ({ reject: [kit], said: 'too soft' }), changed(keys))
      const { text, own } = await searched(host, { text: 'soft', from: 'library' })
      expect(own).toEqual([])
      expect(text).toContain(
        `1 was left out, because it was rejected: ${NOW} "Soft" ("too soft"). keep_verdict {"allow":["${NOW}"]} offers it again.`,
      )
      expect(await offered(host, 'kick')).toEqual(left.map(madeId))
      expect((await rejectedList(host)).join('\n')).toContain(
        `"${NOW}" ("Soft") with all that it plays: "too soft"`,
      )

      await say(host, { allow: ['Soft'] })
      expect(await keptIn(host)).toEqual([])
      expect(await offered(host, 'soft')).toEqual([NOW])
      expect(await offered(host, 'kick')).toHaveLength(HITS.length)
    },
  )

  it('stays out once its file is changed, but for the recording of it that was allowed', async () => {
    const host = await later((kit) => ({ reject: [kit], allow: [madeId(2)] }), changed())
    expect((await searched(host, SEARCH)).own).toEqual([])
    expect([...(await offered(host, 'kick'))].sort()).toEqual([2, 4].map(madeId).sort())
  })

  it('stays an exception to its folder with all that it plays once its file is changed', async () => {
    const host = await later(
      (kit) => ({ reject: [SAMPLES], whole: 'folder', allow: [kit] }),
      changed(),
    )
    expect((await searched(host, SEARCH)).own).toEqual([NOW])
    expect([...(await offered(host, 'kick'))].sort()).toEqual([1, 2, 3].map(madeId).sort())
  })

  it.each([
    ['another name', kitOf('Kits/Hard.sfz', KEYS)],
    ['another kind of file', changed(KEYS, { made: 'dspreset' })],
  ])('is not taken for one of %s, which is out with its recordings alone', async (_, other) => {
    const { id } = other.instrument
    const host = await later((kit) => ({ reject: [kit], said: 'too soft' }), other)
    expect((await searched(host, SEARCH)).own).toEqual([])
    expect(await offered(host, 'kick')).toEqual([madeId(4)])
    expect(await turnedDown(host, id)).toEqual([])
    await say(host, { allow: [id] })
    expect((await searched(host, SEARCH)).own).toEqual([id])
    expect(await offered(host, 'kick')).toHaveLength(HITS.length)
  })

  it('is not taken for one that was made here of what it plays, under its name', async () => {
    const own = changed(KEYS, { own: { version: 1 } })
    const host = await later((kit) => ({ reject: [kit], said: 'too soft' }), own)
    expect((await searched(host, SEARCH)).own).toEqual([])
    expect(await turnedDown(host, NOW)).toEqual([])
    await say(host, { allow: [NOW] })
    expect((await searched(host, SEARCH)).own).toEqual([NOW])
    expect(await offered(host, 'kick')).toEqual([madeId(4)])
  })

  it('is not taken for one that names make of its recordings and of others', async () => {
    const notes = pianoNotes('Old Piano', 'Piano', 100)
    const low = kitOf(
      'Old Piano/Low.sfz',
      [36, 40, 44].map((key, at) => [key, 100 + at] as const),
    )
    const library = libraryOf({ [SAMPLES]: [...notes, low] })
    const host = hostOf({ library })
    await say(host, { reject: [await instrumentIn(library, 'Low')], said: 'muddy' })

    const then = libraryOf({ [SAMPLES]: notes })
    const now = hostOf({ library: then, records: host.records })
    expect((await searched(now, SEARCH)).own).toEqual([await instrumentIn(then, 'Piano')])
    const { own } = await searched(now, { in: SAMPLES, kind: 'one-shot', limit: 40 })
    expect(own).toHaveLength(NOTES.length - 3)
  })
})

describe('an instrument that names make', () => {
  const FOLDER = `${SAMPLES}/Old Piano`

  it.each<readonly [which: string, copied: readonly number[]]>([
    ['the lowest of its notes', [0]],
    ['another of its notes', [6]],
    ['more than one of its notes', [0, 6]],
  ])('goes with the folder of its notes where %s lies elsewhere too', async (_, copied) => {
    const copies = copied.map((index) =>
      listed(`New/Piano ${NOTES[index]}.wav`, { number: 100 + index, seconds: 3 }),
    )
    const host = hostWith({ [SAMPLES]: [...pianoNotes('Old Piano', 'Piano', 100), ...copies] })
    await say(host, { reject: [FOLDER], whole: 'folder', said: 'like a toy' })
    // What is left is what was copied, from where it lies too.
    const kinds = ['instrument', 'one-shot']
    const own = await Promise.all(
      kinds.map(async (kind) => (await searched(host, { in: SAMPLES, kind, limit: 40 })).own),
    )
    expect(own).toEqual([[], copied.map((index) => madeId(100 + index))])
  })

  it.each<readonly [what: string, before: readonly string[], after: readonly string[]]>([
    ['one more recording came to it', NOTES.slice(0, -1), NOTES],
    ['one of its recordings is gone', NOTES, NOTES.slice(0, -1)],
  ])('stays rejected once %s, though it has another id then', async (_, before, after) => {
    const diskOf = (notes: readonly string[]): Disk => ({
      [SAMPLES]: [...pianoNotes('Old Piano', 'Piano', 100, notes), ...kicks('Hits', ['1'], 1)],
    })
    const [first, then] = [libraryOf(diskOf(before)), libraryOf(diskOf(after))]
    const host = hostOf({ library: first })
    const [was, is] = [await instrumentIn(first, 'Piano'), await instrumentIn(then, 'Piano')]
    expect(is).not.toBe(was)

    await say(host, { reject: [was], said: 'like a toy' })
    const later = hostOf({ library: then, records: host.records })
    const { text, own } = await searched(later, { text: 'piano', from: 'library' })
    expect(own).toEqual([])
    expect(text).toContain(
      `1 was left out, because it was rejected: ${is} "Piano" ("like a toy"). keep_verdict {"allow":["${is}"]} offers it again.`,
    )
    // None of what it plays is offered by itself either.
    expect(await offered(later, 'one shot')).toEqual([madeId(1)])
    await say(later, liftIn(text))
    expect(await keptIn(later)).toEqual([])
    expect(await offered(later, 'piano')).toContain(is)
  })

  /** Its folder as it was at first, and once one of its recordings lies in another one. */
  function withOneMoved() {
    const all = pianoNotes('Old Piano', 'Piano', 100)
    const [moved] = pianoNotes('Loose', 'Piano', 106, [NOTES[6]])
    const others = all.filter((_, index) => index !== 6)
    const [first, then] = [all, [...others, moved]].map((files) => libraryOf({ [SAMPLES]: files }))
    return { first, then, moved: madeId(106) }
  }

  it('keeps back a recording that it played then and that lies in another folder since', async () => {
    const { first, then, moved } = withOneMoved()
    expect(await offered(hostOf({ library: then }), 'piano')).toContain(moved)

    const host = hostOf({ library: first })
    await say(host, { reject: [await instrumentIn(first, 'Piano')], said: 'like a toy' })
    const later = hostOf({ library: then, records: host.records })
    expect(await offered(later, 'piano')).toEqual([])
    expect((await searched(later, { in: `${SAMPLES}/Loose` })).own).toEqual([])
  })

  it.each(['name', 'id'])(
    'comes back by its %s without a recording that it does not play any more, where all around it stays out',
    async (by) => {
      const { first, then, moved } = withOneMoved()
      const host = hostOf({ library: first })
      await say(host, { reject: [await instrumentIn(first, 'Piano')], said: 'like a toy' })
      await say(host, { reject: [SAMPLES], whole: 'folder', said: 'too soft' })

      const later = hostOf({ library: then, records: host.records })
      const is = await instrumentIn(then, 'Piano')
      expect(await say(later, { allow: [by === 'id' ? is : 'Piano'] })).toContain('(1 sound)')
      const { own } = await searched(later, { in: SAMPLES, kind: 'one-shot', limit: 40 })
      expect(own).toHaveLength(NOTES.length - 1)
      expect(own).not.toContain(moved)
    },
  )

  it('is not taken for one with a file of its own that plays the same recordings', async () => {
    const keys = NOTES.slice(0, -1).map((_, index) => [36 + 4 * index, 100 + index] as const)
    const libraryWith = (notes: readonly string[]) =>
      libraryOf({
        [SAMPLES]: [
          ...pianoNotes('Old Piano', 'Piano', 100, notes),
          kitOf('Old Piano/Grand.sfz', keys),
        ],
      })
    // Once the last recording is gone the file plays all that is left, and names make nothing beside it.
    const [first, then] = [libraryWith(NOTES), libraryWith(NOTES.slice(0, -1))]
    const host = hostOf({ library: first })
    const [piano, grand] = [await instrumentIn(first, 'Piano'), await instrumentIn(first, 'Grand')]
    await say(host, { reject: [piano], said: 'like a toy' })
    expect(await turnedDown(host, piano)).toEqual(['Piano'])
    expect(await turnedDown(host, grand)).toEqual([])

    const later = hostOf({ library: then, records: host.records })
    expect(await turnedDown(later, grand)).toEqual([])
  })

  it('keeps back what is left of its recordings, where they make none any more', async () => {
    const diskOf = (notes: readonly string[]): Disk => ({
      [SAMPLES]: [...pianoNotes('Old Piano', 'Piano', 100, notes), ...kicks('Hits', ['1'], 1)],
    })
    const [first, then] = [libraryOf(diskOf(NOTES)), libraryOf(diskOf(NOTES.slice(0, 2)))]
    const host = hostOf({ library: first })
    const was = await instrumentIn(first, 'Piano')
    await say(host, { reject: [was], said: 'like a toy' })

    const later = hostOf({ library: then, records: host.records })
    expect(await then.search({ type: 'instrument', limit: 1 })).toMatchObject({ hits: [] })
    expect(await offered(later, 'one shot')).toEqual([madeId(1)])
    await say(later, { allow: [was] })
    expect(await offered(later, 'one shot')).toHaveLength(3)
  })

  it('is another one where it has only a few of the recordings that were rejected', async () => {
    const few = pianoNotes('Old Piano', 'Piano', 100, NOTES.slice(0, 4))
    const others = pianoNotes('Old Piano', 'Piano', 200, NOTES.slice(4))
    const first = libraryOf({ [SAMPLES]: pianoNotes('Old Piano', 'Piano', 100) })
    const then = libraryOf({ [SAMPLES]: [...few, ...others] })
    const host = hostOf({ library: first })
    await say(host, { reject: [await instrumentIn(first, 'Piano')], said: 'like a toy' })

    const later = hostOf({ library: then, records: host.records })
    expect(await offered(later, 'piano')).toEqual([await instrumentIn(then, 'Piano')])
  })

  it('is in the way of nothing else where the library cannot be opened', async () => {
    const library = libraryOf({ [SAMPLES]: pianoNotes('Old Piano', 'Piano', 100) })
    const host = hostOf({ library })
    await say(host, { reject: [await instrumentIn(library, 'Piano')] })
    const refused = () => Promise.reject(new Error('it was written by a later version'))
    const closed = { ...library, refresh: refused, search: refused, get: () => undefined }
    const later = hostOf({ library: closed, records: host.records })
    const { builtIn } = await searched(later, { text: 'felt piano', from: 'built-in' })
    expect(builtIn).toContain('felt-piano')
  })

  it.each<readonly [when: string, isOut: boolean]>([
    ['as the folder was rejected', false],
    ['after it was rejected itself', true],
  ])('stays an exception to its folder with one more recording: %s', async (_, isOut) => {
    const diskOf = (notes: readonly string[]): Disk => ({
      [SAMPLES]: [
        ...pianoNotes('Old Piano', 'Piano', 100, notes),
        ...kicks('Old Piano', ['Low'], 1),
      ],
    })
    const [first, then] = [libraryOf(diskOf(NOTES.slice(0, -1))), libraryOf(diskOf(NOTES))]
    const host = hostOf({ library: first })
    const was = await instrumentIn(first, 'Piano')
    if (isOut) await say(host, { reject: [was], said: 'like a toy' })
    await say(host, { reject: [FOLDER], whole: 'folder', said: 'too soft', allow: [was] })

    const later = hostOf({ library: then, records: host.records })
    expect(await offered(later, 'piano')).toEqual([await instrumentIn(then, 'Piano')])
    const { own } = await searched(later, { in: SAMPLES, kind: 'one-shot', limit: 40 })
    expect([...own].sort()).toEqual(NOTES.map((_, index) => madeId(100 + index)).sort())
  })
})
