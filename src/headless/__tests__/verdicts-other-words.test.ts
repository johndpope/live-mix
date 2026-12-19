// "The brushes are fine now" is seldom said in the words that they were called
// wrong in. Where an entry of "fine" takes nothing back, the answer names what
// still stands and can be meant, each with the call that takes it off. It takes one
// off by itself only where the entry has the words of that one and of no other.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Lesson, wrongIn } from '../listening/lessons'
import { knownBy } from '../listening/spoken-of'
import { compared } from '../listening/standing'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { callTool } from '../tools/tool'
import { readWorkName } from '../tools/works'
import { asideOf, drawsOf, randomTalk, saidIn } from './talks-support'
import { markedWorks } from './tools-support'
import { HARBOUR, NAME, PIECE, report, studio } from './verdicts-support'
import { soundOf } from './works-cases'

vi.setConfig({ testTimeout: 120_000 })
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const DAY = 24 * 60 * 60 * 1000

const of = (version: number): string => `harbour-at-six@${version}`

/** Harbour at six in so many versions, each with the same report. */
async function harbour(versions = 3) {
  const its = studio()
  for (let version = 1; version <= versions; version += 1) await its.made(HARBOUR.title, HARBOUR)
  return its
}

/** What stands of all that they called wrong in something here, in all its versions and the newest first. */
async function standing(host: ToolHost, name = 'harbour-at-six'): Promise<readonly Lesson[]> {
  const said = await saidIn(host)
  const its = said.find(({ work }) => readWorkName(work).name === name)
  return its ? wrongIn(new Set([knownBy(its)]), said) : []
}

/** The same in the words of an entry that takes it off and no other: theirs, or a code with whom it is of. */
const entryOf = ({ code, words = code, parts }: Lesson): string =>
  words === code && parts.length > 0 ? `${code}: ${parts.join(' and ')}` : `${words}`
const open = async (host: ToolHost, name?: string): Promise<string[]> =>
  (await standing(host, name)).map(entryOf)

/** The calls that an answer offers for what they can mean, each as it stands there. */
const offeredIn = (lines: readonly string[]): JsonObject[] =>
  lines.flatMap((line) => {
    const [, call] = /(?:^- |, send it(?: as well)?: )(\{"of":.*?\]\})/.exec(line) ?? []
    return call === undefined ? [] : [JSON.parse(call) as JsonObject]
  })

const IDLE = 'is no code of a report, so it answers nothing'
const SAID = 'The report said hidden_part, narrow and one_bar.'
const SEND_ONE = 'If one of these is what they mean, send that:'

describe('something that they call fine in other words than they called it wrong in', () => {
  it('is answered with the call that takes it off, whichever version they had said it of', async () => {
    const { host, hears, made } = await harbour(2)
    await hears({
      ...{ of: of(2), said: 'Nearly. Only the brushes scratch a bit.' },
      wrong: ['the brushes scratch a bit'],
    })
    await made(HARBOUR.title, HARBOUR)
    const lines = await hears({ of: of(3), said: 'The brush is fine now.', fine: ['the brush'] })
    const call = { of: of(3), fine: ['the brushes scratch a bit'] }
    expect(lines).toEqual([
      `Kept for ${of(3)}.`,
      `"the brush" in "fine" ${IDLE}, and nothing was taken off by that so far. ${SAID}`,
      `If this is what they mean, send it: ${JSON.stringify(call)}.`,
    ])
    expect(await open(host)).toEqual(['the brushes scratch a bit'])
    await hears(call)
    expect(await open(host)).toEqual([])
  })

  it('names what has a word in common with it, the newest first and three at most', async () => {
    const { host, hears } = await harbour()
    for (const [n, words] of [
      'the hats rush',
      'the hum is creepy',
      'more hats in the bridge, please',
      'hats: too loud',
      'it is fine but too long now',
      'the hat rings on',
    ].entries()) {
      await hears({ of: of(1 + (n % 2)), wrong: [words] })
    }
    const lines = await hears({ of: of(3), fine: ['the hats are fine now'] })
    const fine = (words: string): string => `- ${JSON.stringify({ of: of(3), fine: [words] })}`
    expect(lines.slice(2)).toEqual([
      SEND_ONE,
      ...['the hat rings on', 'hats: too loud', 'more hats in the bridge, please'].map(fine),
      'keep_verdict {"of":"harbour-at-six"} tells the 3 others that stand.',
    ])
    expect(await open(host)).toHaveLength(6)
    // Two entries are meant for what either of them can be.
    expect((await hears({ of: of(3), fine: ['the hum', 'the length'] })).slice(1)).toEqual([
      `"the hum" and "the length" in "fine" are no codes of a report, so they answer nothing, and nothing was taken off by that so far. ${SAID}`,
      `If this is what they mean, send it: ${fine('the hum is creepy').slice(2)}. keep_verdict {"of":"harbour-at-six"} tells the 5 others that stand.`,
    ])
  })

  it('names the newest three where nothing has a word in common with it', async () => {
    const { hears } = await harbour()
    for (const words of ['the hats rush', 'it hums', 'too long', 'too short']) {
      await hears({ of: of(1), wrong: [words] })
    }
    const lines = await hears({ of: of(3), fine: ['the end of it'] })
    expect(offeredIn(lines)).toEqual(
      ['too short', 'too long', 'it hums'].map((words) => ({ of: of(3), fine: [words] })),
    )
    expect(lines.at(-1)).toBe(
      'keep_verdict {"of":"harbour-at-six"} tells the other one that stands.',
    )
  })

  it('leaves what was last said of a version made later to a word on the piece as a whole', async () => {
    const { host, hears } = await harbour()
    await hears({ of: of(1), wrong: ['the hats rush'] })
    await hears({ of: of(2), wrong: ['the bass drags'] })
    const first = { of: of(1), said: 'In the first one that was fine.' }
    const [now, whole] = ['the hats rush', 'the bass drags'].map((words) =>
      JSON.stringify({ of: of(3), fine: [words] }),
    )
    const LATER = `What they called wrong in ${of(2)}, which was made later, still stands. If they mean`
    expect((await hears({ ...first, fine: ['the bass'] })).slice(2)).toEqual([
      `${LATER} that, and the piece as a whole, send it as well: ${whole}. keep_verdict {"of":"harbour-at-six"} tells the other one that stands.`,
    ])
    // What they can mean of that version or an older one comes first, and needs no more than that.
    expect((await hears({ ...first, fine: ['the hats and the bass'] })).slice(2)).toEqual([
      `If this is what they mean, send it: ${now}.`,
      `${LATER} that, and the piece as a whole, send it as well: ${whole}.`,
    ])
    await hears({ of: of(3), wrong: ['too long'] })
    expect((await hears({ ...first, fine: ['the end of it'] })).slice(2)).toEqual([
      `If this is what they mean, send it: ${now}.`,
      `What they called wrong in ${of(3)} and ${of(2)}, which were made later, still stands. If they mean one of these, and the piece as a whole, send that as well:`,
      ...['too long', 'the bass drags'].map(
        (words) => `- ${JSON.stringify({ of: of(3), fine: [words] })}`,
      ),
    ])
    // Of the version that it was said of it is as it was.
    expect((await hears({ of: of(2), fine: ['the bass'] })).slice(2, 3)).toEqual([
      `If this is what they mean, send it: ${whole}. keep_verdict {"of":"harbour-at-six"} tells the 2 others that stand.`,
    ])
    expect(await open(host)).toHaveLength(3)
  })

  it('says that of none that was thrown away, since nobody knows what was made before it', async () => {
    const first = await harbour(2)
    await first.hears({ of: of(2), wrong: ['the bass drags'] })
    const { made, hears } = studio({ ...first.host, works: markedWorks() })
    for (const is of ['new', 'newer']) await made(HARBOUR.title, HARBOUR, { document: { is } })
    // Of the one that has its number by now that is known.
    await hears({ of: of(2), liked: ['the lead'] })
    const call = { of: of(2), fine: ['the bass drags'] }
    expect((await hears({ of: of(1), fine: ['the bass'] })).slice(2)).toEqual([
      `If this is what they mean, send it: ${JSON.stringify(call)}.`,
    ])
  })

  it('is told as ever where nothing of that piece stands', async () => {
    const { hears, made } = await harbour()
    await made('Rain')
    await hears({ of: 'rain@1', wrong: ['the hats rush'] })
    const [, ...first] = await hears({ of: of(3), fine: ['the hats'] })
    expect(first).toEqual([
      `"the hats" in "fine" ${IDLE}. ${SAID} What they liked goes into "liked".`,
    ])
    await hears({ of: of(2), wrong: ['the hats rush'] })
    await hears({ of: of(3), fine: ['the hats rush'] })
    expect((await hears({ of: of(3), fine: ['the hats'] })).slice(1)).toEqual(first)
  })

  it('is not meant for what they call wrong in the same breath', async () => {
    const { hears } = await harbour()
    for (const words of ['the hats rush', 'the bass drags']) {
      await hears({ of: of(2), wrong: [words] })
    }
    const lines = await hears({ of: of(3), wrong: ['the bass drags'], fine: ['the end'] })
    expect(offeredIn(lines)).toEqual([{ of: of(3), fine: ['the hats rush'] }])
    expect(lines.join()).not.toContain('tells the')
  })

  it('is not meant for what they say of another one in the same message, which they tell apart themselves', async () => {
    const { host, hears, made } = await harbour(2)
    for (const words of ['the hats rush', 'the bass drags']) {
      await hears({ of: of(1), wrong: [words] })
    }
    // The number in a title does not tell which of two was made later, so neither takes back what is said of the other.
    await made('Harbour at six 2', HARBOUR)
    const second = 'harbour-at-six-2@1'
    const said = 'The hum is creepy in the second. In the first it is fine.'
    /** What the second of two calls is offered that are on one message, and follow each other at once. */
    const offered = async (first: JsonObject, then: JsonObject): Promise<JsonObject[]> => {
      const aside = await asideOf(host)
      await callTool(keepVerdict, { ...first, said }, aside)
      vi.setSystemTime(Date.now() + 5_000)
      const { text } = await callTool(keepVerdict, { ...then, said }, aside)
      return offeredIn(text.split('\n'))
    }
    const hum = 'the hum is creepy'
    const before = ['the bass drags', 'the hats rush'].map((words) => ({
      of: second,
      fine: [words],
    }))
    expect(await offered({ of: second, wrong: [hum] }, { of: of(2), fine: [hum] })).toEqual(before)
    // So it is with one that was made later, and what was wrong in one before it they can mean all the same.
    expect(await offered({ of: of(2), wrong: [hum] }, { of: of(1), fine: ['the end'] })).toEqual(
      before,
    )
    expect(await offered({ of: of(1), wrong: [hum] }, { of: of(2), fine: ['the hum'] })).toEqual([
      { of: second, fine: [hum] },
    ])
  })

  it('names a yes to a reel by its code and whom it was of, and takes off no other one', async () => {
    const { host, hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1, 2, 4] })
    expect((await open(host)).sort()).toEqual([
      'hidden_part: bass',
      'hidden_part: strings',
      'narrow',
    ])
    const lines = await hears({ of: of(3), fine: ['the strings'] })
    expect(offeredIn(lines)).toEqual([{ of: of(3), fine: ['hidden_part: strings'] }])
    await hears(offeredIn(lines)[0])
    expect((await open(host)).sort()).toEqual(['hidden_part: bass', 'narrow'])
  })

  it('is meant for a complaint under the same code where it has one', async () => {
    const { hears } = await harbour()
    await hears({ of: of(1), wrong: ['timing: late claps', 'it hums'] })
    const lines = await hears({ of: of(3), fine: ['timing: the groove'] })
    expect(lines).toEqual([
      `Kept for ${of(3)}.`,
      'The report no longer names timing as what nobody looked at.',
      `If this is what they mean, send it: {"of":"${of(3)}","fine":["timing: late claps"]}.`,
    ])
    // Where nothing stands under that there is nothing to say.
    expect(await hears({ of: of(3), fine: ['dry'] })).toEqual([
      `Kept for ${of(3)}.`,
      'The report did not say dry, so there is nothing to answer in that.',
    ])
  })

  const [BASS, CLAPS] = ['timing: the bass drags', 'timing: the claps are late in the bridge']
  it.each<[string, readonly string[]]>([
    ['everything but the bass is fine now', [CLAPS]],
    ['all fine, apart from the bass', [CLAPS]],
    ['not the bass, all else is fine', [CLAPS]],
    ['all fine but the bass. The claps are tight now', [CLAPS]],
    ['fine everywhere except in the bridge', [BASS]],
    ['timing: everything but the bass is tight now', [CLAPS]],
    // Of the claps nothing stands but what they leave out, and no other one is meant.
    ['the claps are tight now, but not in the bridge', []],
    // Nobody is left out here: nothing tells whether that one drags or is fine.
    ['it dragged, but the bass is tight now', [BASS]],
    ['timing: it dragged, but the bass is tight now', [BASS, CLAPS]],
  ])('is not meant for what is of somebody whom they leave out: %s', async (words, meant) => {
    const { hears, host } = await harbour()
    await hears({ of: of(2), wrong: [BASS, CLAPS] })
    const lines = await hears({ of: of(3), fine: [words] })
    expect(offeredIn(lines)).toEqual(meant.map((each) => ({ of: of(3), fine: [each] })))
    expect(await open(host)).toEqual([BASS, CLAPS])
  })

  it('is not meant for their yes to a place that is of one whom they leave out', async () => {
    const { hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1] })
    await hears({ of: of(2), wrong: [CLAPS] })
    expect(offeredIn(await hears({ of: of(3), fine: ['all fine but the bass'] }))).toEqual([
      { of: of(3), fine: [CLAPS] },
    ])
  })

  it('is told the same of words on a reel of it, and of a sound', async () => {
    const { hears, reel, made } = await harbour()
    await reel()
    await hears({ of: of(2), wrong: ['the brushes scratch a bit'] })
    const [call, ...none] = offeredIn(await hears({ of: NAME, fine: ['the brushes'] }))
    expect([call, none]).toEqual([{ of: of(3), fine: ['the brushes scratch a bit'] }, []])
    const steps = report('Steps', { piece: undefined })
    for (const count of [1, 2]) {
      await made('Steps', steps, { kind: 'sound', audio: [soundOf(count), soundOf(0)] })
    }
    await hears({ of: 'steps@1', wrong: ['the heel drags'] })
    expect(offeredIn(await hears({ of: 'steps@2-2', fine: ['the heel'] }))).toEqual([
      { of: 'steps@2', fine: ['the heel drags'] },
    ])
  })
})

describe('the words of one complaint', () => {
  const PIANO = 'loud: the piano is too loud'

  it.each([
    ['are what stands behind a colon there', PIANO, 'the piano is too loud'],
    ['lack a "the" that it has', 'the brushes scratch a bit', 'Brushes scratch a bit.'],
    ['have a "the" that it lacks', 'brushes scratch a bit', 'the brushes scratch a bit'],
    ['lack both', PIANO, 'piano is too loud'],
    ['lack a "the" behind a code', 'timing: the kick comes late', 'kick comes late'],
  ])('take it off as they are where they %s', async (_, wrong, fine) => {
    const { host, hears } = await harbour()
    await hears({ of: of(2), wrong: [wrong, 'the hum is creepy'] })
    expect(await hears({ of: of(3), fine: [fine] })).toEqual([
      `Kept for ${of(3)}.`,
      `That takes off the lesson from what they said of ${of(2)}: "${wrong}".`,
    ])
    expect(await open(host)).toEqual(['the hum is creepy'])
    // Of the very version that they said it of it goes the same way.
    await hears({ of: of(3), wrong: [wrong] })
    expect(await hears({ of: of(3), fine: [fine] })).toEqual([
      `Kept for ${of(3)}.`,
      `That takes back what they said before: "${wrong}".`,
    ])
    expect(await open(host)).toEqual(['the hum is creepy'])
  })

  it('are left as they are where something else was called wrong in the very same ones, also once that stands no more', async () => {
    const { host, hears } = await harbour()
    const plain = 'the piano is too loud'
    await hears({ of: of(1), wrong: [plain] })
    await hears({ of: of(2), wrong: [PIANO] })
    // It was fine there. What the answer sends for "it is gone by now" is on their first word, and on no other.
    await hears({ of: of(1), fine: [plain] })
    const [now, first] = [
      { of: of(3), fine: ['The piano is too loud.'] },
      { of: of(1), wrong: [plain] },
    ]
    expect((await hears(now)).at(-1)).toBe(
      `If this is what they mean, send it: ${JSON.stringify({ of: of(3), fine: [PIANO] })}.`,
    )
    expect(await open(host)).toEqual([PIANO])
    await hears(first)
    expect(await open(host)).toEqual([PIANO])
  })

  it('are kept as they were said, also of a version before the one that they leave as it is', async () => {
    const { hears, told } = await harbour()
    await hears({ of: of(2), wrong: ['it drags'] })
    for (const version of [1, 2, 3]) {
      await hears({ of: of(version), fine: ['It drags!'] })
      expect((await told({ of: of(version) }))[1]).toMatch(/: Fine: "It drags!"\.$/)
    }
  })

  it('take off none where they are those of two', async () => {
    const { host, hears } = await harbour()
    await hears({ of: of(2), wrong: ['bass: too soft', 'kick: too soft', 'the hum is creepy'] })
    const lines = await hears({ of: of(3), fine: ['too soft'] })
    expect(offeredIn(lines)).toEqual(
      ['bass: too soft', 'kick: too soft'].map((words) => ({ of: of(3), fine: [words] })),
    )
    expect(await open(host)).toHaveLength(3)
  })

  it('are none where they are a name, which does not say what was wrong with it', async () => {
    const { host, hears } = await harbour()
    const all = ['one_speaker claps', 'claps: too soft', 'timing: the claps come late']
    await hears({ of: of(2), wrong: all })
    const lines = await hears({ of: of(3), fine: ['the claps'] })
    expect(offeredIn(lines)).toHaveLength(3)
    expect(await open(host)).toHaveLength(3)
  })

  it.each([
    ['the name of a section', ['timing: the bridge', 'the bridge: too long'], 'bridge'],
    ['two names', ['timing: the claps and the bass', 'claps: too soft'], 'claps and the bass'],
    [
      'one in another',
      ['timing: the claps in the bridge', 'claps: too soft'],
      'claps in the bridge',
    ],
    ['a name behind words of no code', ['boring: the claps', 'claps: too soft'], 'claps'],
  ])('are none either where they are %s', async (_, wrong, fine) => {
    const { host, hears } = await harbour()
    await hears({ of: of(2), wrong })
    const lines = await hears({ of: of(3), fine: [fine] })
    expect(offeredIn(lines)).toEqual(wrong.map((words) => ({ of: of(3), fine: [words] })))
    expect(await open(host)).toEqual(wrong)
  })

  it('are none where whoever has that name is gone from the newest version', async () => {
    const { host, hears, made } = await harbour()
    const wrong = ['timing: the bridge', 'timing: the claps', 'boring: it goes on and on']
    await hears({ of: of(2), wrong })
    const parts = PIECE.parts.filter(({ name }) => name !== 'claps')
    await made(HARBOUR.title, { ...HARBOUR, piece: { ...PIECE, parts, sections: [] } })
    for (const [n, fine] of ['bridge', 'claps'].entries()) {
      const lines = await hears({ of: of(4), fine: [fine] })
      expect(offeredIn(lines)).toEqual([{ of: of(4), fine: [wrong[n]] }])
    }
    expect(await open(host)).toEqual(wrong)
  })

  it('are a code where that is one, whatever else it stands behind', async () => {
    const { host, hears, labels } = await harbour()
    await hears({ of: of(2), wrong: ['claps in the middle: narrow'] })
    await hears({ of: of(3), fine: ['narrow'] })
    expect(await labels()).toEqual(['-narrow told'])
    expect(await open(host)).toEqual(['claps in the middle: narrow'])
  })
})

describe('what can be meant, in any talk', () => {
  /** What they can call fine with no code of a report: a word of what they had said, or none of it. */
  const ENTRIES = ['the claps', 'the bass', 'it', 'harsh', 'leads', 'that one spot', 'the heel']

  /** One of them with what it was last said of: what they said of a sound as a whole is not off with one variation of it. */
  const said = (lesson: Lesson): string => `${entryOf(lesson)} of ${lesson.versions.at(-1)}`

  /** The same without the code in front of it. */
  const behindOf = (lesson: Lesson): string | undefined => entryOf(lesson).split(': ').at(-1)

  /** The number of a version by its name. */
  const numberOf = (name = ''): number => Number(readWorkName(name).version)

  /** The number of the version that one was last said of. */
  const versionOf = ({ versions }: Lesson): number => numberOf(versions.at(-1))

  /** Whether a word on one is on the other as well: the same with a code in front, or under one code and of nobody else. */
  function goWith({ words = '', code, parts }: Lesson, that: Lesson): boolean {
    const letters = [words, that.words ?? ''].map((its) => compared(its.split(': ').at(-1) ?? ''))
    const isOfBoth =
      parts.length * that.parts.length === 0 || parts.some((part) => that.parts.includes(part))
    return code === undefined ? letters[0] === letters[1] : code === that.code && isOfBoth
  }

  it('goes with the call for it as that stands there, and with nothing before that', async () => {
    let sent = 0
    for (let talk = 1; talk <= 90; talk += 1) {
      const { host } = await randomTalk(talk)
      const { oneOf } = drawsOf(talk + 1000)
      const all = await host.works.all()
      const { name, versions } = oneOf(all.filter(({ kind }) => kind !== 'reel'))
      const before = await standing(host, name)
      const send = async (call: JsonObject, to: ToolHost) => {
        const aside = await asideOf(to)
        vi.setSystemTime(Date.now() + DAY)
        const { text, failed } = await callTool(keepVerdict, call, aside)
        const left = (await standing(aside, name)).map(said)
        return { talk, call, text, failed, aside, left }
      }
      const heard = `${name}@${oneOf(versions)}`
      const idle = await send({ of: heard, fine: [oneOf(ENTRIES)] }, host)
      expect(idle).toMatchObject({ failed: undefined, left: before.map(said) })
      const calls = offeredIn(idle.text.split('\n'))
      const [, later = ''] = idle.text.split('What they called wrong in ')
      expect({ ...idle, isAny: calls.length > 0 }).toMatchObject({ isAny: before.length > 0 })
      for (const call of calls) {
        // One call can be for what they said of two versions, and then the later one counts.
        const isFor = (is: (lesson: Lesson) => string | undefined): Lesson[] =>
          before
            .filter((lesson) => JSON.stringify(call.fine) === JSON.stringify([is(lesson)]))
            .sort((one, other) => versionOf(other) - versionOf(one))
        const [named, alone] = [[entryOf, behindOf].flatMap(isFor), isFor(({ code }) => code)]
        const [that] = [...named, ...alone]
        const came = await send(call, idle.aside)
        expect(came).toMatchObject({ failed: undefined })
        if (!that) throw new Error(`Nothing stands that ${JSON.stringify(call)} is on, in ${talk}.`)
        const isApart = later.includes(JSON.stringify(call))
        const isLater = versionOf(that) > numberOf(heard)
        expect({ ...idle, call, isApart }).toMatchObject({ isApart: isLater })
        expect({ ...came, isOff: !came.left.includes(said(that)) }).toMatchObject({ isOff: true })
        // The code alone is on all that was said under it.
        const isOnBoth = (lesson: Lesson): boolean =>
          named.length > 0 ? goWith(lesson, that) : alone.includes(lesson)
        const others = before.filter((lesson) => !isOnBoth(lesson)).map(said)
        expect(came.left).toEqual(expect.arrayContaining(others))
        sent += 1
      }
    }
    expect(sent).toBeGreaterThan(80)
  })
})
