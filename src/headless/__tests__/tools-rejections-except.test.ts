// One thing out of something wider that was rejected: a sound out of its folder,
// a preset out of its instrument. Whoever allows it has that thing back and no
// more, and what is wider stays rejected until it is named itself.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { madeId } from '../../library/__tests__/made-sounds'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { memoryRecords, type Records } from '../tools/records'
import { readRejections } from '../tools/rejections'
import { type KeptWork } from '../tools/works'
import {
  DISK,
  instrumentIn,
  keptIn,
  kicks,
  liftIn,
  MORE,
  PACKS,
  pianoNotes,
  type Said,
  say,
  searched,
  trialOf,
  WHEN,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, libraryOf, listed } from './tools-support'
import { soundOf, upTo, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
/** A folder that is called as the instrument in it is, with two sounds beside the twelve that make it. */
const FOLDER = `${SAMPLES}/Bright Keys`
const NOTES = upTo(12).map((number) => madeId(199 + number))
const KICKS = [madeId(301), madeId(302)]

let host: ToolHost
let library: ToolLibrary
/** The instrument by its id, and as an answer calls it. */
let keys: string
let called: string
let of: KeptWork

beforeEach(async () => {
  library = libraryOf({
    [SAMPLES]: [
      ...pianoNotes('Bright Keys', 'Bright Keys', 200),
      ...kicks('Bright Keys', ['Low', 'High'], 301),
      ...kicks('Kicks', ['Dry'], 310),
    ],
  })
  host = hostOf({ library })
  keys = await instrumentIn(library, 'Bright Keys')
  called = `${keys} "Bright Keys"`
  of = trialOf([
    ['felt-piano', 'Felt Piano'],
    ['felt-piano', 'Felt Piano: Hall', 'Hall'],
    [keys, 'Bright Keys'],
  ])
})

const sorted = (...ids: readonly string[]): readonly string[] => [...ids].sort()

/** All of the folder that is offered. A search for any kind tells of an instrument and not of what that plays. */
async function offered(its: ToolHost = host): Promise<readonly string[]> {
  const kinds = ['instrument', 'one-shot'] as const
  const found = await Promise.all(
    kinds.map((kind) => searched(its, { in: SAMPLES, kind, limit: 40 })),
  )
  return sorted(...found.flatMap(({ own }) => own).filter((id) => id !== madeId(310)))
}

const REJECTED: Said = { reject: ['Bright Keys'], whole: 'folder', said: 'horrible' }
const WHOLE_FOLDER: Said = { reject: [PACKS], whole: 'folder' }
const WHOLE_SERIES: Said = { reject: [madeId(1)], whole: 'series', said: 'all alike' }

describe('a sound of a folder that was rejected', () => {
  it('comes back alone with all that it plays, and the rest of the folder stays out', async () => {
    await say(host, REJECTED)
    expect(await offered()).toEqual([])
    expect(await say(host, { of, allow: ['3'], said: 'but not the pack' })).toBe(
      `${called} is offered again. The rest of the folder "Bright Keys" stays out (2 sounds).`,
    )
    expect(await offered()).toEqual(sorted(keys, ...NOTES))
    // The folder is still rejected for what was said of it.
    expect(await keptIn(host)).toMatchObject([
      { what: 'folder', within: SAMPLES, id: 'Bright Keys', why: 'horrible' },
    ])
    const { text } = await searched(host, { text: 'kick', from: 'library' })
    expect(text).toContain('2 were left out, because they were rejected: the folder "Bright Keys"')
  })

  it('can be one that is played by an instrument, which stays out itself', async () => {
    await say(host, REJECTED)
    expect(await say(host, { allow: [NOTES[3]] })).toBe(
      `${NOTES[3]} "Bright Keys C3" is offered again. The rest of the folder "Bright Keys" stays out (13 sounds).`,
    )
    expect(await offered()).toEqual([NOTES[3]])
  })

  it('stays in where the call that rejects the folder says so', async () => {
    const said = await say(host, { of, ...REJECTED, allow: ['3'] })
    expect(said.split('\n')).toEqual([
      `Nothing in the folder "${FOLDER}" is offered again ("horrible"), but for ${called}. That leaves out 2 sounds now, and what comes into it later too.`,
      `${called} is still offered.`,
    ])
    expect(await offered()).toEqual(sorted(keys, ...NOTES))
  })

  it('is named with two others, and the rest that stay in are counted', async () => {
    const said = await say(host, { ...REJECTED, allow: NOTES.slice(0, 4) })
    const [first, second, third] = NOTES
    expect(said).toContain(
      `, but for ${first} "Bright Keys C2", ${second} "Bright Keys E2", ${third} "Bright Keys G#2" and 1 more. That leaves`,
    )
  })

  it('can be the one that says which folder is meant', async () => {
    const [low] = KICKS
    const said = await say(host, { ...REJECTED, reject: [low], allow: [low] })
    expect(said.split('\n')).toEqual([
      `Nothing in the folder "${FOLDER}" is offered again ("horrible"), but for ${low} "Kick Low". That leaves out 13 sounds now, and what comes into it later too.`,
      `${low} "Kick Low" is still offered.`,
    ])
    expect(await offered()).toEqual([low])
  })

  it('is one, by however many of its names it is allowed', async () => {
    const said = await say(host, { of, ...REJECTED, allow: ['3', keys] })
    expect(said.split('\n')).toEqual([
      expect.stringContaining(`is offered again ("horrible"), but for ${called}. That leaves`),
      `${called} is still offered.`,
    ])
    const [{ except }] = await keptIn(host)
    expect(except).toMatchObject([{ what: 'instrument', id: keys }])
  })

  it('is left out for as long as it is rejected itself, and the folder is told beside it', async () => {
    await say(host, { of, reject: ['3'], said: 'sounds like a toy' })
    await say(host, REJECTED)
    const { text } = await searched(host, { text: 'bright keys', kind: 'instrument', in: SAMPLES })
    expect(text).toContain(
      `1 was left out, because it was rejected: ${called} ("sounds like a toy"). The folder "Bright Keys" ("horrible") was rejected as well. keep_verdict {"allow":["${keys}"]} offers it again.`,
    )
    // What that call says it does.
    expect(await say(host, liftIn(text))).toBe(
      `${called} is offered again. The rest of the folder "Bright Keys" stays out (2 sounds).`,
    )
    expect(await offered()).toEqual(sorted(keys, ...NOTES))
  })

  it('has three of the folders over it named beside it, and the others counted', async () => {
    host = hostOf({ library: libraryOf({ [SAMPLES]: kicks('A/B/C/D', ['Dry'], 1) }) })
    await say(host, { reject: [madeId(1)] })
    for (const folder of ['A', 'A/B', 'A/B/C', 'A/B/C/D']) {
      await say(host, { reject: [`${SAMPLES}/${folder}`], whole: 'folder' })
    }
    const { text } = await searched(host, { text: 'kick', in: SAMPLES })
    expect(text).toContain(`1 was left out, because it was rejected: ${madeId(1)} "Kick Dry" (`)
    expect(text).toMatch(/ The folder "\w" \(.*?\), .* and 1 more were rejected as well\. /)
  })

  it('is meant before the folder that is called the same, and how all of that comes back is told', async () => {
    await say(host, REJECTED)
    expect(await say(host, { allow: ['Bright Keys'] })).toBe(
      `${called} is offered again. The rest of the folder "Bright Keys" stays out (2 sounds). keep_verdict {"allow":["${FOLDER}"]} offers all of it again.`,
    )
    expect(await say(host, { allow: [FOLDER] })).toBe(`The folder "${FOLDER}" is offered again.`)
    expect(await keptIn(host)).toEqual([])
    expect(await offered()).toHaveLength(15)
  })

  it('is so on every host that reads what was kept', async () => {
    await say(host, { of, ...REJECTED, allow: ['3'] })
    const other = hostOf({ library, records: host.records })
    expect(await offered(other)).toEqual(sorted(keys, ...NOTES))
  })
})

describe('what was rejected by itself and with something wider', () => {
  const [lowest] = NOTES
  const ALONE: Said = { reject: [lowest], said: 'too low' }

  it.each<readonly [wider: string, said: Said, rest: string]>([
    ['its folder', { reject: [FOLDER] }, 'the folder "Bright Keys" stays out (13 sounds)'],
    ['all of the library', { reject: [SAMPLES] }, 'the folder "Samples" stays out (14 sounds)'],
    [
      'its series',
      { reject: [lowest], whole: 'series' },
      'the series "Bright Keys C#" stays out (3 sounds)',
    ],
  ])('comes back by its plain name where %s is out as well', async (_, wider, rest) => {
    for (const both of [
      [ALONE, wider],
      [wider, ALONE],
    ]) {
      const its = hostOf({ library })
      for (const each of both) await say(its, each)
      expect(await say(its, { allow: ['Bright Keys C2'] })).toBe(
        `${lowest} "Bright Keys C2" is offered again. The rest of ${rest}.`,
      )
      expect(await offered(its)).toContain(lowest)
    }
  })

  it('comes back in the call that rejects what is wider', async () => {
    const [low] = KICKS
    await say(host, { reject: ['Kick Low'], said: 'boomy' })
    const said = await say(host, { ...REJECTED, allow: ['Kick Low'] })
    expect(said.split('\n')).toEqual([
      `Nothing in the folder "${FOLDER}" is offered again ("horrible"), but for ${low} "Kick Low". That leaves out 13 sounds now, and what comes into it later too.`,
      `${low} "Kick Low" is offered again.`,
    ])
    expect(await offered()).toEqual([low])
  })

  // The one is a number as well, and the other an instrument of the package.
  it.each(['808', 'Felt Piano'])(
    'comes back by a name that leads elsewhere too: %s',
    async (name) => {
      const own = [listed(`Odd/${name}.wav`, { number: 1 }), listed('Odd/Other.wav', { number: 2 })]
      const its = hostOf({ library: libraryOf({ [SAMPLES]: own }) })
      await say(its, { reject: [madeId(1)] })
      await say(its, { reject: [`${SAMPLES}/Odd`] })
      expect(await say(its, { allow: [name] })).toBe(
        `${madeId(1)} "${name}" is offered again. The rest of the folder "Odd" stays out (1 sound).`,
      )
      expect(await offered(its)).toEqual([madeId(1)])
    },
  )

  it('comes back by its id where the package has that name too and all of that is out', async () => {
    const own = [listed('Odd/Bells.wav', { number: 1 }), listed('Odd/Other.wav', { number: 2 })]
    const its = hostOf({ library: libraryOf({ [SAMPLES]: own }) })
    await say(its, { reject: ['modal-bells'], whole: 'instrument' })
    await say(its, { reject: [`${SAMPLES}/Odd`] })
    expect(await wrongIn(its, { allow: ['Bells'] })).toEqual([
      `"Bells" is the name of 2 things that were rejected. Send the one that is meant: ${madeId(1)} or modal-bells.`,
    ])
    await say(its, { allow: ['modal-bells'] })
    // Now it is the name of one alone.
    await say(its, { allow: ['Bells'] })
    expect(await offered(its)).toEqual([madeId(1)])
  })

  it('is told to stay out where its name is the id of what comes back of the package', async () => {
    const own = [1, 2].map((number) => listed(`${number}/owl.wav`, { number }))
    const its = hostOf({ library: libraryOf({ [SAMPLES]: own }) })
    const both: Said = { reject: ['owl', SAMPLES] }
    await say(its, both)
    const [first, second] = [1, 2].map(madeId)
    expect(await say(its, { allow: ['owl'] })).toBe(
      `owl is offered again. What else is called so stays out, and goes by its id: ${first} "owl" and ${second} "owl".`,
    )
    // What the same call brings back does not.
    await say(its, both)
    const [said] = (await say(its, { allow: ['owl', first] })).split('\n')
    expect(said).toBe(
      `owl is offered again. What else is called so stays out, and goes by its id: ${second} "owl".`,
    )
    expect(await offered(its)).toEqual([first])
  })

  it('comes back by a name that its folder has too, and how all of that does is told', async () => {
    await say(host, { of, reject: ['3'], said: 'sounds like a toy' })
    await say(host, REJECTED)
    expect(await say(host, { allow: ['Bright Keys'] })).toBe(
      `${called} is offered again. The rest of the folder "Bright Keys" stays out (2 sounds). keep_verdict {"allow":["${FOLDER}"]} offers all of it again.`,
    )
    expect(await offered()).toEqual(sorted(keys, ...NOTES))
  })
})

describe('what was allowed of something wider', () => {
  /** The folder is out, but for the instrument in it. */
  beforeEach(() => say(host, { of, ...REJECTED, allow: ['3'] }))

  it('ends with the rejection that it was allowed of', async () => {
    await say(host, { allow: [FOLDER] })
    expect(await offered()).toHaveLength(15)
    expect(await say(host, REJECTED)).not.toContain('but for')
    expect(await offered()).toEqual([])
  })

  it('ends where it is rejected again itself', async () => {
    await say(host, { of, reject: ['3'], said: 'no, it is a toy' })
    expect(await offered()).toEqual([])
    const kept = await keptIn(host)
    expect(kept.map(({ what }) => what).sort()).toEqual(['folder', 'instrument'])
    expect(kept.flatMap(({ except = [] }) => except)).toEqual([])
  })

  it('ends where what is wider is rejected anew with no word of it, and that is told', async () => {
    const said = await say(host, { ...REJECTED, said: 'all of it, really' })
    expect(said).toBe(
      `Nothing in the folder "${FOLDER}" is offered again ("all of it, really"). It was rejected already ("horrible", of trial-of-keys@1), and this takes the place of that. That leaves out 14 sounds now, and what comes into it later too. That ends what was allowed of it: ${called}. To keep that one: "allow":["${keys}"] in the same call.`,
    )
    expect(await offered()).toEqual([])
  })

  it('has no word of it where both are rejected at once', async () => {
    const said = await say(host, { reject: [FOLDER, keys], said: 'no, all of it' })
    expect(said).not.toContain('That ends')
    expect(await offered()).toEqual([])
  })

  it('goes on where what is wider is rejected anew and it is allowed again', async () => {
    const said = await say(host, { of, ...REJECTED, allow: ['3'], said: 'all the others' })
    expect(said).not.toContain('That ends')
    expect(await offered()).toEqual(sorted(keys, ...NOTES))
    expect(await keptIn(host)).toMatchObject([{ why: 'all the others' }])
  })

  it('is none any more where it is rejected again but for something in it', async () => {
    const [lowest] = NOTES
    const said = await say(host, {
      ...{ of, reject: ['3'], said: 'the lowest note and no more', allow: [lowest] },
    })
    expect(said.split('\n')).toEqual([
      `${called} is not offered again, nor the 12 recordings it plays ("the lowest note and no more"), but for ${lowest} "Bright Keys C2".`,
      `${lowest} "Bright Keys C2" is still offered. The rest of the folder "Bright Keys" stays out (13 sounds).`,
    ])
    expect(await offered()).toEqual([lowest])
  })

  it('stays as something else is rejected, or allowed beside it', async () => {
    await say(host, { reject: ['Kick Dry'] })
    await say(host, { allow: [KICKS[0]] })
    expect(await offered()).toEqual(sorted(keys, ...NOTES, KICKS[0]))
  })
})

describe('several calls that are read before any of them is kept', () => {
  /** What each of them comes to, kept in this order. */
  async function atOnce(...all: readonly Said[]): Promise<void> {
    const read = await Promise.all(all.map((said) => readRejections({ when: WHEN, ...said }, host)))
    for (const each of read) {
      if ('wrong' in each) throw new Error(each.wrong.join('\n'))
      await each.keep()
    }
  }
  beforeEach(() => say(host, REJECTED))

  it('each allow what they name of one folder', async () => {
    const some = [...NOTES.slice(0, 2), ...KICKS]
    await Promise.all(some.map((id) => say(host, { allow: [id] })))
    expect(await offered()).toEqual(sorted(...some))
  })

  it('bring back no folder that one of them has allowed again', async () => {
    await atOnce({ allow: [FOLDER] }, { allow: [KICKS[0]] })
    expect(await keptIn(host)).toEqual([])
  })

  it('leave out what one of them rejects by itself, whatever another allows', async () => {
    const [low, high] = KICKS
    await atOnce({ allow: [high] }, { reject: [low], said: 'boomy' }, { allow: [NOTES[0]] })
    expect(await offered()).toEqual(sorted(high, NOTES[0]))
    expect((await keptIn(host)).map(({ why }) => why).sort()).toEqual(['boomy', 'horrible'])
  })

  it('are kept also where the one before them could not be', async () => {
    const { records = memoryRecords() } = host
    let isFull = true
    const keep: Records['keep'] = (...its) =>
      isFull ? Promise.reject(new Error('the disk is full')) : records.keep(...its)
    const full: ToolHost = { ...host, records: { ...records, keep } }
    await expect(say(full, { allow: [KICKS[0]] })).rejects.toThrow('the disk is full')
    isFull = false
    await say(full, { allow: [KICKS[1]] })
    expect(await offered()).toEqual([KICKS[1]])
  })
})

describe('what several wider ones keep out', () => {
  it('is offered in spite of each of them, and what stays out of each is told', async () => {
    const [first] = NOTES
    await say(host, { reject: [first], whole: 'series', said: 'all alike' })
    await say(host, { reject: [keys], said: 'a toy' })
    await say(host, REJECTED)
    const said = await say(host, { allow: [first] })
    expect(said).toContain(`${first} "Bright Keys C2" is offered again.`)
    expect(said).toContain(`The rest of ${called} stays out (11 sounds).`)
    expect(said).toContain('The rest of the series "Bright Keys C#" stays out (3 sounds).')
    expect(said).toContain('The rest of the folder "Bright Keys" stays out (13 sounds).')
    expect(await offered()).toEqual([first])
  })

  /** The kicks of the larger folders that are offered. */
  const kicksIn = async (its: ToolHost): Promise<readonly string[]> => {
    const { own } = await searched(its, { text: 'kick', from: 'library', limit: 40 })
    return sorted(...own)
  }
  const MORE_KICKS = [11, 12, 13].map(madeId)

  it('is a folder in one that was rejected, or the series in it', async () => {
    const its = hostOf({ library: libraryOf(DISK) })
    await say(its, WHOLE_FOLDER)
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS))
    const allow = [`${PACKS}/Kicks`]
    expect(await say(its, { allow })).toBe(
      `The folder "${PACKS}/Kicks" is offered again. The rest of the folder "Packs" stays out (14 sounds).`,
    )
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, ...[1, 2, 3, 4].map(madeId)))
    // There is nothing more to allow of it.
    expect(await say(its, { allow })).toBe(
      `The folder "${PACKS}/Kicks" is not rejected, so nothing was changed.`,
    )
    await say(its, WHOLE_SERIES)
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, madeId(4)))
  })

  it.each<readonly [first: string, said: readonly [Said, Said]]>([
    ['the folder', [WHOLE_FOLDER, WHOLE_SERIES]],
    ['the series', [WHOLE_SERIES, WHOLE_FOLDER]],
  ])('is a series, where %s was rejected first', async (_, [first, then]) => {
    const its = hostOf({ library: libraryOf(DISK) })
    await say(its, first)
    await say(its, then)
    expect(await say(its, { allow: [`${PACKS}/Kicks/Kick #`] })).toBe(
      `The series "Kick #" in "${PACKS}/Kicks" is offered again. The rest of the folder "Packs" stays out (15 sounds).`,
    )
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, ...[1, 2, 3].map(madeId)))
    // One of it is rejected as any other sound is.
    await say(its, { reject: [madeId(2)] })
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, ...[1, 3].map(madeId)))
  })

  it.each([`${PACKS}/Kicks/Kick #`, 'Packs/Kicks/Kick #'])(
    'is a series that was not rejected itself, by what it would be called then: %s',
    async (asked) => {
      const its = hostOf({ library: libraryOf(DISK) })
      await say(its, WHOLE_FOLDER)
      expect(await say(its, { allow: [asked] })).toBe(
        `The series "Kick #" in "${PACKS}/Kicks" is offered again. The rest of the folder "Packs" stays out (15 sounds).`,
      )
      expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, ...[1, 2, 3].map(madeId)))
      expect(await say(its, { allow: [asked] })).toBe(
        `The series "Kick #" in "${PACKS}/Kicks" is not rejected, so nothing was changed.`,
      )
    },
  )

  it('is a folder that is rejected again but for one sound in it', async () => {
    const its = hostOf({ library: libraryOf(DISK) })
    const folder = `${PACKS}/Kicks`
    await say(its, WHOLE_FOLDER)
    await say(its, { allow: [folder] })
    await say(its, { reject: [folder], said: 'but the third can stay', allow: [madeId(3)] })
    expect(await kicksIn(its)).toEqual(sorted(...MORE_KICKS, madeId(3)))
  })
})

describe('a sound that lies in two folders', () => {
  const both = kicks('Kicks', ['1'], 1)
  const hostNow = (): ToolHost => hostOf({ library: libraryOf({ [PACKS]: both, [MORE]: both }) })

  it('is an exception to each that is out, also to one that it is offered beside', async () => {
    const its = hostNow()
    await say(its, { reject: [`${PACKS}/Kicks`], whole: 'folder' })
    await say(its, { reject: [madeId(1)] })
    expect(await say(its, { allow: [madeId(1)] })).toBe(
      `${madeId(1)} "Kick 1" is offered again. The rest of the folder "Kicks" stays out.`,
    )
    await say(its, { reject: [`${MORE}/Kicks`], whole: 'folder' })
    expect((await searched(its, { text: 'kick', from: 'library' })).own).toEqual([madeId(1)])
  })

  it('counts as left out once neither offers it any more', async () => {
    const its = hostNow()
    expect(await say(its, { reject: [`${PACKS}/Kicks`], whole: 'folder' })).toContain(
      'That leaves out nothing now',
    )
    expect(await say(its, { reject: [`${MORE}/Kicks`], whole: 'folder' })).toContain(
      'That leaves out 1 sound now',
    )
    // It is offered from the one that is allowed again, and only from there.
    await say(its, { allow: [`${MORE}/Kicks`] })
    const { own, text } = await searched(its, { text: 'kick', from: 'library' })
    expect(own).toEqual([madeId(1)])
    expect(text).toContain('in "Kicks"')
  })
})

describe('a preset of an instrument that was rejected', () => {
  const pianos = async (): Promise<readonly string[]> =>
    (
      await searched(host, { text: 'felt piano', kind: 'instrument', from: 'built-in', limit: 40 })
    ).builtIn.filter((each) => each.startsWith('felt-piano'))

  it('comes back alone', async () => {
    const before = await pianos()
    await say(host, { reject: ['felt-piano'], said: 'too dull' })
    expect(await pianos()).toEqual([])
    expect(await say(host, { of, allow: ['2'] })).toBe(
      'felt-piano with the preset "Hall" is offered again. The rest of felt-piano stays out.',
    )
    expect(await pianos()).toEqual(['felt-piano: Hall'])
    // All of it comes back where it is named itself.
    expect(await say(host, { allow: ['felt-piano'] })).toBe('felt-piano is offered again.')
    expect(await pianos()).toEqual(before)
    expect(await keptIn(host)).toEqual([])
  })

  it.each(['felt-piano', 'Felt piano'])(
    'stays out alone where it was rejected itself and the instrument is allowed again: %s',
    async (asked) => {
      const before = await pianos()
      await say(host, { reject: ['felt-piano: Felt'], said: 'too dark' })
      await say(host, { reject: ['felt-piano'], said: 'too dull' })
      expect(await say(host, { allow: [asked] })).toBe(
        'felt-piano is offered again. 1 of it is still left out, because it was rejected: felt-piano with the preset "Felt" ("too dark"). keep_verdict {"allow":["felt-piano: Felt"]} offers it again.',
      )
      // As it comes it is the same sound.
      expect(await pianos()).toEqual(
        before.filter((each) => each !== 'felt-piano' && each !== 'felt-piano: Felt'),
      )
    },
  )

  it('is told where the name of its instrument has another one back', async () => {
    await say(host, { reject: ['felt-piano: Felt'], said: 'too dark' })
    await say(host, { reject: ['felt-piano: Bare'], said: 'it clacks' })
    const said = await say(host, { allow: ['felt-piano'] })
    expect(said).toBe(
      'felt-piano with the preset "Felt" is offered again. 1 of it is still left out, because it was rejected: felt-piano with the preset "Bare" ("it clacks"). keep_verdict {"allow":["felt-piano: Bare"]} offers it again.',
    )
    expect(await say(host, liftIn(said))).toBe(
      'felt-piano with the preset "Bare" is offered again.',
    )
  })

  it('can be the one that it comes with, which is the instrument as it comes', async () => {
    await say(host, { reject: ['felt-piano'] })
    await say(host, { allow: ['felt-piano: Felt'] })
    expect([...(await pianos())].sort()).toEqual(['felt-piano', 'felt-piano: Felt'])
  })
})

describe('one of the sounds that something made here is', () => {
  it('is offered where all of them but this one were rejected', async () => {
    await host.works.keep(
      workOf('Step', 1, 'sound'),
      upTo(4).map((number) => soundOf(number)),
    )
    const isOut = async (id: string): Promise<boolean> =>
      (await rejectedIn(host)).by({ id }) !== undefined
    expect(await say(host, { reject: ['step@1'], allow: ['step@1-3'] })).toContain(
      'step@1 "Step" is not offered again (no reason was given), but for step@1-3 "Step".',
    )
    expect([await isOut('step@1'), await isOut('step@1-2'), await isOut('step@1-3')]).toEqual([
      ...[true, true, false],
    ])
    await say(host, { reject: ['step@1-3'] })
    expect(await isOut('step@1-3')).toBe(true)
  })
})
