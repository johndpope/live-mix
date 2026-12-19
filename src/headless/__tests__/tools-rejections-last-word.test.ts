// The later word counts. What a person turned down and asked for again, in
// whatever order and however wide, comes to what was said last of each sound.
// Whoever says no to something wider takes back what was allowed of it, and the
// answer tells of that. No list goes on saying that it is offered.

import { rejectedIn } from '../tools/rejections-kept'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { madeId } from '../../library/__tests__/made-sounds'
import { type LibraryEntry } from '../../library/types'
import { pick, seededRandom } from '../../score/__tests__/fixtures'
import { catalogueEntries } from '../catalogue'
import { writtenOf } from '../tools/bank-names'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { type ToolLibrary } from '../tools/library'
import { soundFoldersTool } from '../tools/sound-folders'
import {
  answerOf,
  instrumentIn,
  kicks,
  NOTES,
  pianoNotes,
  type Said,
  say,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, libraryOf, listed } from './tools-support'
import { soundOf, upTo, workOf } from './works-cases'

vi.setConfig({ testTimeout: 120_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
const [KEYS, OLD, NEW, LOOSE] = ['Keys', 'Keys/Old Piano', 'Keys/New', 'Loose'].map(
  (folder) => `${SAMPLES}/${folder}`,
)
const LOWEST = madeId(100)

let library: ToolLibrary
let host: ToolHost
/** The instrument by its id. */
let piano: string

beforeEach(async () => {
  library = libraryOf({
    [SAMPLES]: [
      ...pianoNotes('Keys/Old Piano', 'Piano', 100),
      ...kicks('Keys/Old Piano', ['Low', 'High'], 201),
      ...kicks('Keys/New', ['1', '2', '3', 'Round'], 301),
      // One of those lies in another folder as well.
      listed('Loose/Thud.wav', { number: 301, seconds: 0.4 }),
      listed('Loose/Clap.wav', { number: 401, seconds: 0.4 }),
    ],
  })
  host = hostOf({ library })
  piano = await instrumentIn(library, 'Piano')
})

/** What each list says that is offered of something all the same. */
async function leftIn(): Promise<readonly string[]> {
  const lines = (await answerOf(keepVerdict, {}, host)).split('\n')
  return lines.flatMap((line) => {
    const [, left = ''] = line.split(', but for ')
    return [...left.matchAll(/"([^"]+)"(?: \("[^"]*"\))?/g)].map(([, handle]) => handle)
  })
}

describe('what was allowed of something, once that goes with something else', () => {
  /** The folder is out, but for the lowest note of the piano in it. */
  beforeEach(async () => {
    await say(host, { reject: [OLD], said: 'out of tune' })
    await say(host, { allow: ['Piano C2'] })
  })
  const called = `${LOWEST} "Piano C2"`

  it('is out with it, which is said with what keeps it', async () => {
    const said = await say(host, { reject: ['Piano'], said: 'not the piano itself' })
    expect(said).toBe(
      `${piano} "Piano" is not offered again, nor the 12 recordings it plays ("not the piano itself"). That ends what was allowed of it: ${called}. To keep that one: "allow":["${LOWEST}"] in the same call.`,
    )
    expect((await rejectedIn(host)).by({ id: LOWEST })).toMatchObject({ what: 'instrument' })
    for (const text of [
      await answerOf(keepVerdict, {}, host),
      await answerOf(soundFoldersTool, {}, host),
      await answerOf(soundFoldersTool, { in: OLD }, host),
    ]) {
      expect(text).toContain('out of tune')
      expect(text).not.toContain('but for')
    }
  })

  it('stays where the same call says so', async () => {
    const said = await say(host, { reject: ['Piano'], said: 'no', allow: [LOWEST] })
    expect(said).not.toContain('That ends')
    expect((await rejectedIn(host)).by({ id: LOWEST })).toBeUndefined()
    expect(await leftIn()).toEqual([LOWEST, LOWEST])
  })

  it('is offered again with what took it along', async () => {
    for (const wider of [piano, SAMPLES]) {
      await say(host, { reject: [wider], said: 'no' })
      expect((await rejectedIn(host)).by({ id: LOWEST })).toBeDefined()
      await say(host, { allow: [wider] })
      expect((await rejectedIn(host)).by({ id: LOWEST })).toBeUndefined()
      expect(await leftIn()).toContain(LOWEST)
    }
  })

  it('is no other one that has its name in another folder', async () => {
    const door = workOf('Door', 1, 'sound')
    const takes = [1, 2, 3].map((number) => soundOf(number))
    await host.works.keep(door, takes)
    await say(host, { reject: ['door@1'], said: 'dull' })
    await say(host, { allow: ['door@1-2'] })
    const { records } = host
    const elsewhere = hostOf({ records })
    await elsewhere.works.keep({ ...door, document: { title: 'Another door' } }, [soundOf(1)])
    await say(elsewhere, { reject: ['door@1'], said: 'thin' })
    expect(await leftIn()).toEqual([LOWEST, 'door@1-2'])
  })
})

// --- Whatever is said ----------------------------------------------------------------------------------

/** Something that can be said no to: what it is called, how wide it is, and all that belongs to it. */
interface Named {
  readonly name: string
  /** Of two that have a sound in common the narrower lies in the other. */
  readonly wide: number
  /** What stands for it by itself: a sound at each of its places, or a folder. It is offered while one of these is. */
  readonly is: readonly string[]
  /** That, and all that goes with it. */
  readonly has: ReadonlySet<string>
  /** What of that comes back alone, where something wider stays out. */
  readonly gives?: ReadonlySet<string>
}
interface Word {
  readonly its: Named
  readonly isNo: boolean
}

/** Whether the last word on something was a no. A yes counts against each no to the same, or to what that lies in. */
const isOut = (one: string, words: readonly Word[]): boolean =>
  words.some(({ its, isNo }, index) => {
    const takesBack = ({ its: other, isNo: isOther }: Word): boolean =>
      !isOther && (other === its || (other.wide < its.wide && (other.gives ?? other.has).has(one)))
    return isNo && its.has.has(one) && !words.slice(index + 1).some(takesBack)
  })

describe('some hundred words of a person on what they have and what there is', () => {
  const [BLOOM, PULSE] = ['dusk: Slow bloom', 'dusk: Wide pulse']
  /** What is the first of these presets with effects behind it. It goes with that, and stays out where all else of the instrument does. */
  const SWELL = 'evening-swell'
  const BANK = [BLOOM, PULSE, SWELL]

  /** Where something of the library lies. An instrument that names make lies where its recordings do. */
  const pathsOf = ({ places, name }: LibraryEntry): readonly string[] =>
    places.length > 0 ? places.map(({ path }) => `${SAMPLES}/${path}`) : [`${OLD}/${name}`]

  /** All that they can name here. */
  async function namedHere(): Promise<readonly Named[]> {
    const { hits } = await library.search({ limit: Infinity })
    const all = hits.flatMap(({ entry }) => pathsOf(entry).map((path) => ({ id: entry.id, path })))
    const that = (isIts: (id: string, path: string) => boolean): readonly string[] =>
      all.flatMap(({ id, path }) => (isIts(id, path) ? [`${id} ${path}`] : []))
    const series = (name: string, files: RegExp): Named => ({
      ...{
        name,
        wide: 1,
        is: [name],
        has: new Set([name, ...that((_, path) => files.test(path))]),
      },
    })
    const each = [
      series(`${OLD}/Piano C#`, /Piano C\d\.wav$/),
      series(`${NEW}/Kick #`, /Kick \d\.wav$/),
    ]
    const folders = [SAMPLES, KEYS, OLD, NEW, LOOSE]
    const folder = (name: string, wide: number): Named => {
      const lies = [...folders, ...each.map((its) => its.name)].filter((its) =>
        its.startsWith(`${name}/`),
      )
      const sounds = that((_, path) => path.startsWith(`${name}/`))
      return { name, wide, is: [name], has: new Set([name, ...lies, ...sounds]) }
    }
    const sound = (name: string): Named => {
      const is = that((id) => id === name)
      return { name, wide: 0, is, has: new Set(is) }
    }
    const notes = NOTES.map((_, index) => madeId(100 + index))
    return [
      ...[folder(SAMPLES, 5), folder(KEYS, 4), folder(OLD, 3), folder(NEW, 3), folder(LOOSE, 3)],
      ...each,
      {
        ...{ name: piano, wide: 1, is: that((id) => id === piano) },
        has: new Set(that((id) => id === piano || notes.includes(id))),
      },
      ...[LOWEST, ...[104, 201, 301, 302, 401].map(madeId)].map(sound),
      { name: 'dusk', wide: 2, is: ['dusk'], has: new Set(['dusk', ...BANK]) },
      { name: BLOOM, wide: 1, is: [BLOOM], has: new Set([BLOOM, SWELL]), gives: new Set([BLOOM]) },
      ...[PULSE, SWELL].map((name) => ({ name, wide: 0, is: [name], has: new Set([name]) })),
    ]
  }

  /** Which of all that is offered now. */
  async function offeredNow(): Promise<readonly string[]> {
    const rejected = await rejectedIn(host)
    const { hits } = await library.search({ limit: Infinity })
    const bank = catalogueEntries().filter((entry) => BANK.includes(writtenOf(entry)))
    return [
      ...hits.flatMap(({ entry }) => (rejected.by(entry) ? [] : [entry.id])),
      ...bank.flatMap((entry) => (rejected.by(entry) ? [] : [writtenOf(entry)])),
    ]
  }
  /** The same as they said it. */
  async function askedFor(words: readonly Word[]): Promise<readonly string[]> {
    const { hits } = await library.search({ limit: Infinity })
    const isLeft = (entry: LibraryEntry): boolean =>
      pathsOf(entry).some((path) => !isOut(`${entry.id} ${path}`, words))
    return [
      ...hits.flatMap(({ entry }) => (isLeft(entry) ? [entry.id] : [])),
      ...BANK.filter((name) => !isOut(name, words)),
    ]
  }

  it.each(upTo(12))('come to what was said last of each: walk %i', async (seed) => {
    const random = seededRandom(seed)
    const all = await namedHere()
    const words: Word[] = []
    const isOffered = ({ is }: Named): boolean => is.some((one) => !isOut(one, words))
    const log: string[] = []
    for (let step = 0; step < 40; step += 1) {
      const [its, other] = [pick(random, all), pick(random, all)]
      const isNo = random() < 0.6
      const back = !isNo ? its : other.wide < its.wide && random() < 0.5 ? other : undefined
      const said: Said = {
        ...(isNo && { reject: [its.name], said: 'no' }),
        ...(back && { allow: [back.name] }),
      }
      const before = await leftIn()
      if (isNo) words.push({ its, isNo })
      // What is offered already is not asked for again: that changes nothing.
      if (back && !isOffered(back)) words.push({ its: back, isNo: false })
      const answer = await say(host, said)
      log.push(JSON.stringify(said), ...answer.split('\n').map((line) => `  ${line}`))

      const offered = [...(await offeredNow())].sort()
      expect({ offered, log }).toEqual({ offered: [...(await askedFor(words))].sort(), log })
      // What a list says to be offered all the same is, and what was until now and is not any more is told.
      const now = await leftIn()
      const isLie = (name: string): boolean =>
        !all.some((each) => each.name === name && isOffered(each))
      expect({ lies: now.filter(isLie), log }).toEqual({ lies: [], log })
      const ended = [...new Set(before)].filter((name) => isNo && isLie(name) && name !== its.name)
      const [, kept = '[]'] = /"allow":(\[.*?\]) in the same call\./.exec(answer) ?? []
      const told = [...(JSON.parse(kept) as string[])].sort()
      expect({ told, log }).toEqual({ told: ended.sort(), log })
    }
  })
})
